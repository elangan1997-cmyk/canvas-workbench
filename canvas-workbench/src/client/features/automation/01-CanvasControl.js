    // Resolve against every take, including those folded behind another version.
    // Never guess which family a bare "V2" refers to without a selection.
    function controlVideoIds(step, view) {
      const {node_ids, label, version} = step;
      if (node_ids) return node_ids;
      if (!label && !version) {
        if (!view.targets.length) throw new Error('请指定视频名称或选中视频');
        return view.targets;
      }
      const normalize = s=>String(s).toLowerCase().replace(/[\s·《》「」]/g,'');
      const fragment = normalize(label || '');
      const family = !label && view.clipIds.length===1 && view.versions.items.get(view.clipIds[0])?.family;
      let matches = view.nodes.filter(view.playable).map(n=>({
        id:n.id, name:normalize(view.labelFor(n)), take:view.versions.items.get(n.id)
      })).filter(m=>(!family || m.take?.family===family) && (!version || version===m.take?.number) && m.name.includes(fragment));
      const exact = matches.filter(m=>m.name===fragment || m.take && normalize(m.take.heading)===fragment);
      if (exact.length) matches = exact;
      if (!version && matches.length>1 && matches[0].take && matches.every(m=>m.take?.family===matches[0].take.family)) {
        const selected = matches.find(m=>view.clipIds.length===1 && view.clipIds[0]===m.id);
        matches = selected ? [selected] : matches.filter(m=>m.take.latest);
      }
      if (matches.length>1 && view.clipIds.length===1) {
        const pinned=matches.find(m=>m.id===view.clipIds[0]);
        if (pinned) return [pinned.id];
      }
      if (matches.length>1) throw new Error('多个视频符合要求，请核对完整名称再选。'+matches.slice(0,5).map(m=>view.labelFor(view.node(m.id))).join('、'));
      if (!matches.length) throw new Error('找不到对应视频或版本，请用 video_load 核对');
      return [matches[0].id];
    }

    function latestStoryboardClips(view) {
      if (!view.shots.length || view.shots.length>12) throw new Error('自动选取需要 1 至 12 个分镜，请指定子集');
      const latest=[...view.versions.items.values()].filter(t=>t.kind==='shot' && t.latest);
      return view.shots.map((shot,i)=>{
        const take=latest.find(t=>t.family===JSON.stringify(['shot',[shot.id]]));
        if (!take || !view.playable(take.node)) throw new Error('镜头 '+(i+1)+' 缺少可播放版本，已保留当前选区');
        return take.node.id;
      });
    }
    const controlTitles = {
      latest_shots:'选中最新镜头',tag_images:'标记图片',sort_images:'整理图片',vectorize:'转为 SVG',image_preset:'设置生图规格',
      state:'读取选区', images:'切到图文', video:'切到视频', select_images:'定位图片', to_video:'传送到视频',
      return_video:'回到原片', select_video:'定位视频', to_image:'传送到图文', compare:'打开对比',
      fit:'全览画布', layout:'整理节点', works:'查看作品', versions:'查看版本', voice:'打开配音',
      materials:'查看素材', jobs:'查看后台任务', dark:'深色画布', light:'浅色画布', save:'保存项目',
      pull_ps:'取 PS 图层', pull_ai:'取 AI 对象', send_ps:'发回 PS', send_ai:'发回 AI'
    };
    async function runCanvasControl(steps, env) {
      const {read, check, signal, progress, confirm} = env;
      const results = [];
      const pause = () => new Promise(resolve=>setTimeout(resolve,40));
      const wait = async (test,text,ms=6500) => {
        const start=Date.now();
        for (;;) {
          check();
          const state=read(), match=test(state);
          if (match) return match;
          if (Date.now()-start>ms) throw new Error(text);
          await pause();
        }
      };
      const same = (a,b) => a.length===b.length && a.every((v,i)=>v===b[i]);
      const graph = () => {
        check();
        const view=read().graph;
        if (!view || !read().video) throw new Error('视频画布不可用，请退出预览再试');
        if (view.error || view.blocked) throw new Error(view.error || '视频画布正在编辑，请稍后再试');
        return view;
      };
      const flushGraph = async (refresh=false) => {
        const revision=await graph().flush(refresh);
        await wait(s=>s.graph?.revision===revision && !s.graph.pending,'未确认视频画布版本');
        return graph();
      };
      const switchTo = async video => {
        check();
        if (read().video!==video) {
          if (!video && read().graph) await flushGraph();
          check();
          await read().switchWorkspace(video);
          await wait(s=>s.video===video,'切换画布失败，请检查保存状态');
        }
        if (!video) return;
        await wait(s=>s.graph?.loaded || s.graph?.error,'视频画布还未就绪，请退出预览');
        return flushGraph(true);
      };
      const selectImages = async (ids, focus=true) => {
        check();
        const a=read();
        if (!ids?.length) throw new Error('没有选中图片，请先读取 inspect 并指定 element_ids');
        if (ids.length>30) throw new Error('一次最多操作 30 张图片');
        const images=imagesInReadingOrder(a.scene()?.elements||[]);
        if (ids.some(id=>!images.some(el=>el.id===id && !el.locked))) throw new Error('图片已移除或锁定，未改变选区');
        if (focus) a.focusImages(ids);
        await wait(s=>s.ids.length===ids.length && s.ids.every(id=>ids.includes(id)),'图片选区未能同步');
        return ids;
      };
      const selectClips = async ids => {
        const g=graph();
        if (!ids.length || ids.length>12 || ids.some(id=>!g.playable(g.node(id)))) throw new Error('请指定 1 至 12 个有效视频');
        g.select(ids);
        await pause();
        await wait(s=>s.graph && !s.graph.wall && same(s.graph.clipIds,ids) && s.graph.binding==='ready','视频选区没有同步到当前对话');
        return graph();
      };
      const seek = async (id, seconds) => {
        const v=await wait(s=>s.graph?.player(id),'版本播放器没有加载');
        v.pause();
        await graphRestorePosition(v,seconds ?? v.currentTime,signal);
        if (graph().player(id)!==v || graph().clipIds[0]!==id) throw new Error('播放版本已切换，停止取帧');
        return v;
      };
      const clipSummary = (g,ids) => ids.map(id=>({nodeId:id,name:g.labelFor(g.node(id)),seconds:Number((g.player(id)?.currentTime || 0).toFixed(3))}));
      const perform = async step => {
        const op=step.op, start=read();
        if (op==='latest_shots') {
          const ids=latestStoryboardClips(await switchTo(true));
          return {nodeIds:ids,clips:clipSummary(await selectClips(ids),ids)};
        }
        if (op==='image_preset') {
          const size=step.ratio==='auto'?'auto':IMAGE_RATIO_OPTIONS.find(v=>v.label===step.ratio)?.value;
          if (step.ratio && !size) throw new Error('不支持的生图比例');
          if (size) await chatRatioSettings.select('imageSize',size);
          check();
          if (step.count) await chatRatioSettings.select('imageCount',step.count);
          const saved=chatRatioSettings.snapshot();
          if (saved.error || saved.saving || size && saved.imageSize!==size || step.count && saved.imageCount!==step.count)
            throw new Error(saved.error || '生图设置已变更，请核对工作台的比例和数量');
          return {};
        }
        if (op==='state') {
          const g=start.video && start.graph;
          return {ids:start.ids,imageCount:imagesInReadingOrder(start.scene()?.elements||[]).length,
            ...(g ? {nodeIds:g.targets,clips:clipSummary(g,g.clipIds),nodeCount:g.nodes.length,revision:g.revision} : {})};
        }
        if (op==='light' || op==='dark') {
          if (start.dark!==(op==='dark')) start.toggleTheme();
          await wait(s=>s.dark===(op==='dark'),'画布主题未更新');
          return {};
        }
        if (op==='save') {
          if (start.graph) await flushGraph();
          check();
          await read().save();
          return {};
        }
        if (op==='fit') {
          if (start.video) graph().fit(); else await start.fitImages();
          return {};
        }
        if (op==='video' || op==='images') {
          const view=await switchTo(op==='video');
          if (view) { view.canvas(); await wait(s=>s.graph && !s.graph.wall && !s.graph.pane,'未回到节点画布'); }
          else { read().closePanels(); await wait(s=>!s.comparing && !s.jobs && !s.materials,'未回到图文画布'); }
          return {};
        }
        if (['versions','works','voice','layout'].includes(op)) {
          const view=await switchTo(true);
          if (op==='layout') {
            if (!view.nodes.length) throw new Error('尚无可整理的节点');
            view.layout();
            return {revision:(await flushGraph()).revision,nodeCount:view.nodes.length};
          }
          view.show(op);
          await wait(s=>op==='voice' ? s.graph?.pane==='voice' : s.graph?.wall===(op==='versions'?'versions':true),'没有可显示的作品或版本');
          return {};
        }
        if (op==='select_video' || op==='to_image' || op==='return_video') {
          const frame=op==='return_video' && start.scene()?.elements?.find(el=>!el.isDeleted && el.id===(step.element_ids || start.ids)[0])?.customData?.dshVideoFrame;
          if (op==='return_video' && (!frame || (step.element_ids || start.ids).length!==1)) throw new Error('请指定一张有来源的传送帧');
          const view=await switchTo(true);
          const ids=frame ? [frame.id] : controlVideoIds(step,view);
          if (frame && view.file(frame.id)!==frame.file) throw new Error('原视频已被移除或替换');
          if (op!=='to_image') {
            const g=await selectClips(ids);
            const at=frame ? frame.time : step.seconds;
            if (at!==undefined) {
              if (ids.length!==1) throw new Error('定位秒数时请指定一个视频');
              await seek(ids[0],at);
            }
            return {nodeIds:ids,clips:clipSummary(g,ids)};
          }
          const images=[],frames=[];
          if (step.times && ids.length!==1) throw new Error('多秒数取帧请指定一条视频');
          const rev=view.revision;
          for (const id of ids) {
            const item=view.node(id);
            if (item?.type==='image' && !step.times && step.seconds===undefined) { images.push(...graphImageIds(item)); continue; }
            const g=await selectClips([id]);
            for (const at of step.times || [step.seconds]) {
              await confirm();
              const player=await seek(id,at);
              const time=Number(player.currentTime.toFixed(3));
              const [picture]=await graphCapture(player,[time]);
              if (graph().revision!==rev || graph().player(id)!==player || graph().clipIds[0]!==id) throw new Error('视频已变化，请重新核对版本');
              const image=await g.importCaptured(item,picture,time,signal);
              check();
              images.push(image);
              frames.push({nodeId:id,name:g.labelFor(item),seconds:time});
            }
          }
          await switchTo(false);
          return {ids:await selectImages([...new Set(images)]),frames};
        }
        if (op==='to_video') {
          const ids=step.element_ids || start.ids;
          if (!ids.length || ids.length>30 || ids.some(id=>!videoSources(start.scene()).some(el=>el.id===id)))
            throw new Error('请指定 1 至 30 张已加载的 PNG 或 JPEG 图片');
          if (!start.video) { await start.save(); check(); }
          const view=await switchTo(true);
          const id=view.addImages(ids);
          const updated=await flushGraph();
          if (!id || !same(graphImageIds(updated.node(id)),ids)) throw new Error('未能核对传送的参考图');
          return {ids,nodeIds:[id],revision:updated.revision};
        }
        await switchTo(false);
        const a=read();
        if (op==='sort_images') {
          const imageCount=await a.organize(step,[],signal);
          check();
          await read().save();
          return {imageCount};
        }
        if (op==='materials' || op==='jobs') {
          a.show(op);
          await wait(s=>s[op],'面板未打开');
          return {};
        }
        if (op==='pull_ps' || op==='pull_ai') {
          const {ids}=await a.adobe(op,'pull',[],check);
          return {ids:await selectImages(ids)};
        }
        const ids=await selectImages(step.element_ids || a.ids,!!step.element_ids || op==='select_images');
        if (op==='select_images') return {ids};
        if (op==='tag_images') {
          if (await a.organize(step,ids,signal)!==ids.length) throw new Error('标色图片数量不一致，请核对画布');
          check();
          await read().save();
          return {ids};
        }
        if (op==='vectorize') {
          const outputs=[];
          if (ids.length>8) throw new Error('本地转矢量每次最多处理 8 张图片');
          for (const id of ids) {
            await confirm();
            const path=await read().vectorize(id,step.vector_mode || 'flat',signal,check);
            const output=await wait(s=>s.scene()?.elements?.find(el=>!el.isDeleted && el.customData?.dshSourcePath===path),'未确认 SVG 上画布，请核对输出',15000);
            outputs.push(output.id);
            await read().save();
          }
          return {ids:await selectImages(outputs)};
        }
        if (op==='send_ps' || op==='send_ai') {
          await confirm();
          const current=read();
          if (ids.length!==current.ids.length || ids.some(id=>!current.ids.includes(id))) throw new Error('图片选区已改变，已停止发回');
          return {ids,...await current.adobe(op,'send',ids,check)};
        }
        if (op==='compare') {
          const compared=read().compare(ids);
          if (!compared) throw new Error('需要两张图片，或一帧带有原图的画面');
          await wait(s=>s.comparing===compared,'对比未打开');
          return {compared:compared.items.slice(0,2).map(v=>v.id)};
        }
        throw new Error('未支持的工作台操作');
      };
      try {
        for (const [i,step] of steps.entries()) {
          await confirm();
          check();
          progress((i+1)+'/'+steps.length+' · '+controlTitles[step.op]);
          const result=await perform(step);
          check();
          results.push({op:step.op,mode:read().video?'video':'images',...result});
        }
        return results;
      } catch (err) {
        const failed=steps[results.length];
        throw new Error('已完成 '+results.length+'/'+steps.length+' 步，'+controlTitles[failed.op]+'中止。'+(signal.aborted?'操作已停止':err.message));
      }
    }

    async function receiveCanvasControl(command, json, read, stopSignal, setProgress, feedback) {
      const {id,sessionId,project,deadline}=command;
      const address={id,sessionId,project};
      const token=read()?.token;
      const controller=new AbortController(),signal=controller.signal;
      const cancel=()=>controller.abort();
      stopSignal.addEventListener('abort',cancel,{once:true});
      const timer=setTimeout(cancel,Math.max(0,deadline-Date.now()));
      const check=()=>{
        signal.throwIfAborted();
        const s=read();
        if (!s || Date.now()>=deadline || !s.valid(token,project,sessionId)) throw new Error('工作台已切换或正忙，请核对当前画布');
      };
      try {
        if (stopSignal.aborted || document.hidden || !read()?.valid(token,project,sessionId)) return;
        const {lease,steps}=await json('control-claim',address);
        if (!lease || !steps) return;
        address.lease=lease;
        let response;
        try {
          const confirm=async()=>{check();await json('control-claim',address);check();};
          const progress=text=>setProgress({text,cancel});
          const results=await runCanvasControl(steps,{check,read,signal,confirm,progress});
          response={results};
        } catch (error) {response={error:String(error.message || error).slice(0,400)};}
        if (read()?.valid(token,project,sessionId)) feedback(response.error ? '⚠ '+response.error : '✓ Agent 已完成 '+steps.length+' 步');
        // Never rerun a step when delivery of a receipt fails.
        await json('canvas-result',{...address,...response});
      } finally {
        stopSignal.removeEventListener('abort',cancel);
        clearTimeout(timer);
        setProgress(old=>old?.cancel===cancel ? null : old);
      }
    }
