import assert from 'node:assert/strict';
import test from 'node:test';
import { makeFakeCtx } from '../integration/host-harness.mjs';
import { buildRequests } from '../integration/api-requests.mjs';

test('实机采样跳过打开文件夹，独立 Host 仍覆盖打开项目的接口', () => {
  const route = '/dsh-canvas/open-project';
  const isolated = buildRequests('fixture');
  assert.equal(isolated.filter(r => r.path === route).length, 1);
  assert.deepEqual(buildRequests('fixture', { live: true }), isolated.filter(r => r.path !== route));
});

test('测试环境只记录桌面打开请求，普通子进程仍然真实执行', async () => {
  const { subprocess } = makeFakeCtx();
  // Use nonexistent executables so a regression cannot pop up Finder during this test.
  const encoded = Buffer.from("$p = 'fixture'; Start-Process explorer.exe -ArgumentList $p", 'utf16le').toString('base64');
  const commands = [
    ['/mock-dsh/bin/open', 'fixture'],
    ['/mock-dsh/bin/open', '-R', 'fixture/file.mp4'],
    ['/mock-dsh/bin/xdg-open', 'fixture'],
    ['Z:\\mock-dsh\\Explorer.exe', 'fixture'],
    ['Z:\\mock-dsh\\powershell.exe', '-NoProfile', '-EncodedCommand', encoded]
  ];
  for (const argv of commands) {
    const handle = subprocess.spawn({ argv, cwd: 'fixture' });
    assert.equal((await handle.done).exitCode, 0);
    assert.equal(handle.collected.stderr.readFrom(0).text, '');
    await handle.terminate();
  }
  const other = subprocess.spawn({ argv: [process.execPath, '-e', "process.stdout.write('ok')"] });
  assert.equal((await other.done).exitCode, 0);
  assert.equal(other.collected.stdout.readFrom(0).text, 'ok');
  assert.deepEqual(subprocess.desktopOpens, commands.map(argv => ({ argv, cwd: 'fixture' })));
  assert.deepEqual(makeFakeCtx().subprocess.desktopOpens, []);
});
