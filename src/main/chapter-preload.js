'use strict';
// All a chapter window can do: get its chapter, keep main up to date, and send it back. There's no way to save from here.
const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('chapter', {
  init: () => ipcRenderer.invoke('chapter:init'),
  changed: (text) => ipcRenderer.send('chapter:text', text),
  send: (text) => ipcRenderer.invoke('chapter:send', text),
  notSent: (reason) => ipcRenderer.invoke('chapter:not-sent', reason),
  reportPending: (pending) => ipcRenderer.send('close-guard:state', { pending: !!pending }),
  onCloseRequest: (fn) => ipcRenderer.on('close-guard:save', async (_e, id) => {
    let ok = false;
    try { ok = (await fn()) === true; } finally { ipcRenderer.send('close-guard:saved', { id, ok }); }
  }),
});
