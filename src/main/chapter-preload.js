'use strict';
// All a chapter window can do: get its chapter, keep main up to date, and send it back. There's no way to save from here.
const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('chapter', {
  init: () => ipcRenderer.invoke('chapter:init'),
  changed: (text) => ipcRenderer.send('chapter:text', text),
  send: (text) => ipcRenderer.invoke('chapter:send', text),
});
