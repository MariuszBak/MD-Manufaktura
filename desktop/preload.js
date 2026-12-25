'use strict';
const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('desktop', {
  platform: process.platform,
  onOpen(fn) { ipcRenderer.on('open', (_, file) => fn(file)); ipcRenderer.send('ready'); },
  onMenu(fn) { ipcRenderer.on('menu', (_, id) => fn(id)); },
  read: (id) => ipcRenderer.invoke('read', id),
  write: (id, text) => ipcRenderer.invoke('write', id, text),
  near: (id, path) => ipcRenderer.invoke('near', id, path),
  menu: (list) => ipcRenderer.send('menu', list),
  chrome: (color, symbols) => ipcRenderer.send('chrome', color, symbols),
  keep: (on) => ipcRenderer.invoke('keep', on),
  onBlocked(fn) { ipcRenderer.on('blocked', () => fn()); },
  locate: (what) => ipcRenderer.invoke('locate', what),
  trash: (what) => ipcRenderer.invoke('trash', what),
});
