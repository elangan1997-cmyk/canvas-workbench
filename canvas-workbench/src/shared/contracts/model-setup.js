// The Agent can propose public connection details only. Secret entry stays
// in the local form and is deliberately absent from this contract.
export function canvasModelProposal(input) {
  const allowed = ['category', 'model', 'baseUrl', 'protocol', 'voice'];
  if (!input || Object.keys(input).some(k => !allowed.includes(k)) ||
      !['image','video','voice'].includes(input.category)) {
    throw new Error('请选择图像、视频或配音。密钥只能在本机模型设置中填写。');
  }
  const {category} = input;
  const clean = (value, max) => {
    if (value == null || value === '') return '';
    if (typeof value !== 'string' || value.length > max ||
        /[\x00-\x1f\x7f]|(?:^|[^a-z0-9])(?:sk-|bearer\s|AIza|ghp_|xox[baprs]-|eyJ[a-z0-9_-]+\.|(?:api[_-]?key|token|secret)[=:])/i.test(value)) {
      throw new Error('请检查公开参数。API Key 只能填入密钥栏。');
    }
    return value.trim();
  };
  let baseUrl = clean(input.baseUrl, 512);
  const model = clean(input.model, 160), voice = clean(input.voice, 100);
  if (voice && category !== 'voice' || input.protocol &&
      (category !== 'video' || !['ark','openai'].includes(input.protocol))) throw new Error('模型类型与音色或协议不匹配。');
  if (baseUrl) {
    const invalid = () => { throw new Error('请提供不含凭据、参数或片段的 HTTPS 基础地址。'); };
    if (!/^https?:\/\/[a-z0-9.-]+(?::\d+)?(?:\/[a-z0-9._~\/-]*)?$/i.test(baseUrl)) invalid();
    let url;
    try { url = new URL(baseUrl); } catch { invalid(); }
    const local = category !== 'image' && /^http:\/\/(?:127\.0\.0\.1|localhost):\d+(?:\/|$)/i.test(baseUrl) && url.port;
    if (!local && (url.protocol !== 'https:' || !url.hostname.includes('.') || /^[\d.]+$/.test(url.hostname) ||
        /\.(?:local|localhost|internal|lan|home|arpa)$/i.test(url.hostname))) invalid();
    const suffix = /\/(images\/(?:generations|edits)|audio\/speech|videos|contents\/generations\/tasks)\/?$/i.exec(url.pathname);
    if (suffix) {
      const family = suffix[1].toLowerCase().split('/')[0];
      if ((family === 'images' ? 'image' : family === 'audio' ? 'voice' : 'video') !== category) {
        throw new Error('接口地址与当前类型不匹配，请切换模型类型。');
      }
      url.pathname = url.pathname.slice(0, -suffix[0].length);
    }
    baseUrl = url.href.replace(/\/+$/, '');
    if (category === 'image') baseUrl = baseUrl.replace(/\/v1$/i, '');
    if (category === 'video' && suffix) {
      const protocol = suffix[1].toLowerCase() === 'videos' ? 'openai' : 'ark';
      if (input.protocol && input.protocol !== protocol) throw new Error('视频接口地址与所选协议不匹配。');
      return {category, baseUrl, model, protocol};
    }
  }
  if (category === 'video') {
    const protocol = input.protocol || (/^https:\/\/ark\.[\w.-]+\.volces\.com(?:\/|$)/i.test(baseUrl) ? 'ark' : 'openai');
    if (!baseUrl && protocol === 'ark') baseUrl = 'https://ark.cn-beijing.volces.com/api/v3';
    return {category, baseUrl, model, protocol};
  }
  return {category, baseUrl, model, ...(category === 'voice' ? {voice} : {})};
}
