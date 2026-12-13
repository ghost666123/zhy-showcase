importScripts('https://cdn.jsdelivr.net/pyodide/v0.27.7/full/pyodide.js');
const engine = (async () => {
  const py = await loadPyodide();
  for (const [source, target] of [['browser_market.py','market.py'],['risk.py','risk.py'],['research.py','research.py']]) {
    const response = await fetch('./'+source);
    if (!response.ok) throw new Error('策略模块加载失败');
    py.FS.writeFile(target, await response.text());
  }
  py.runPython('import json, market, research');
  return py;
})();
self.onmessage = async ({data:{id, action, raw, profile}}) => {
  try {
    const py = await engine;
    py.globals.set('snapshot_text',raw);
    py.runPython('market.DATA = market.inspect_snapshot(snapshot_text)');
    let result;
    if (action==='report') {
      py.globals.set('profile_text',JSON.stringify(profile));
      result = py.runPython("research.prepared.cache_clear(); json.dumps(research.report('browser',json.loads(profile_text)),ensure_ascii=False)");
    } else {
      result = py.runPython("json.dumps({'latest':max(market.DATA[market.INDEX])})");
    }
    self.postMessage({id, value:JSON.parse(result)});
  } catch (error) {
    self.postMessage({id,error:error.message.trim().split('\n').at(-1)});
  }
};
