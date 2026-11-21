/** TIVO — sandboxed in-browser JS runner (Web Worker, no DOM, timeout). Returns real output only. */
export interface RunResult { ok: boolean; logs: string[]; result?: string; error?: string; durationMs: number; timedOut: boolean }
const WORKER_SRC = `self.onmessage=async(e)=>{const logs=[];const c=(...a)=>logs.push(a.map(String).join(' '));self.console={log:c,error:c,warn:c,info:c};
self.fetch=undefined;self.XMLHttpRequest=undefined;self.WebSocket=undefined;self.importScripts=undefined;
try{const r=await (new Function('"use strict";return (async()=>{'+e.data+'\\n})()'))();self.postMessage({ok:true,logs,result:r===undefined?undefined:String(r)})}
catch(err){self.postMessage({ok:false,logs,error:String(err&&err.message||err)})}}`;
export function runJs(code: string, timeoutMs = 5000): Promise<RunResult> {
  const start = Date.now();
  if (typeof Worker === "undefined" || typeof Blob === "undefined") return Promise.resolve({ ok: false, logs: [], error: "local runtime unavailable", durationMs: 0, timedOut: false });
  const url = URL.createObjectURL(new Blob([WORKER_SRC], { type: "text/javascript" }));
  const w = new Worker(url);
  return new Promise((resolve) => {
    const done = (r: Omit<RunResult, "durationMs">) => { clearTimeout(t); w.terminate(); URL.revokeObjectURL(url); resolve({ ...r, durationMs: Date.now() - start }); };
    const t = setTimeout(() => done({ ok: false, logs: [], error: "timeout", timedOut: true }), timeoutMs);
    w.onmessage = (e) => done({ ...e.data, timedOut: false });
    w.onerror = (e) => done({ ok: false, logs: [], error: e.message || "worker error", timedOut: false });
    w.postMessage(code);
  });
}
