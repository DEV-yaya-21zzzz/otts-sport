import { contextBridge, ipcRenderer } from 'electron';
import type { GymApi } from '../shared/types';

const api: GymApi = {
  auth: {
    getUsers: () => ipcRenderer.invoke('auth:getUsers'),
    getSession: () => ipcRenderer.invoke('auth:getSession'),
    login: (userId, pin) => ipcRenderer.invoke('auth:login', userId, pin),
    logout: () => ipcRenderer.invoke('auth:logout'),
    createUser: (data) => ipcRenderer.invoke('auth:createUser', data),
    updateUser: (data) => ipcRenderer.invoke('auth:updateUser', data),
  },
  dashboard: {
    getSummary: () => ipcRenderer.invoke('dashboard:getSummary'),
  },
  checkin: {
    scan: (code) => ipcRenderer.invoke('checkin:scan', code),
    voidVisit: (visitId, reason) => ipcRenderer.invoke('checkin:voidVisit', visitId, reason),
    listRecent: (limit) => ipcRenderer.invoke('checkin:listRecent', limit),
  },
  members: {
    list: (filter) => ipcRenderer.invoke('members:list', filter),
    get: (id) => ipcRenderer.invoke('members:get', id),
    create: (data) => ipcRenderer.invoke('members:create', data),
    update: (data) => ipcRenderer.invoke('members:update', data),
    regenerateCode: (id) => ipcRenderer.invoke('members:regenerateCode', id),
    settleCredit: (memberId, amount) => ipcRenderer.invoke('members:settleCredit', memberId, amount),
  },
  plans: {
    list: (includeInactive) => ipcRenderer.invoke('plans:list', includeInactive),
    create: (data) => ipcRenderer.invoke('plans:create', data),
    update: (data) => ipcRenderer.invoke('plans:update', data),
  },
  subscriptions: {
    renew: (input) => ipcRenderer.invoke('subscriptions:renew', input),
<<<<<<< HEAD
=======
    extendEndDate: (subscriptionId, newEndsOn) =>
      ipcRenderer.invoke('subscriptions:extendEndDate', subscriptionId, newEndsOn),
    transfer: (subscriptionId, toMemberId) =>
      ipcRenderer.invoke('subscriptions:transfer', subscriptionId, toMemberId),
>>>>>>> 5f0c3ac (Initial commit)
  },
  products: {
    list: (includeInactive) => ipcRenderer.invoke('products:list', includeInactive),
    create: (data) => ipcRenderer.invoke('products:create', data),
    update: (data) => ipcRenderer.invoke('products:update', data),
    addStockMove: (data) => ipcRenderer.invoke('products:addStockMove', data),
    getByBarcode: (barcode) => ipcRenderer.invoke('products:getByBarcode', barcode),
  },
  pos: {
    createSale: (input) => ipcRenderer.invoke('pos:createSale', input),
  },
  invoices: {
    list: (date) => ipcRenderer.invoke('invoices:list', date),
    get: (id) => ipcRenderer.invoke('invoices:get', id),
    void: (id, reason) => ipcRenderer.invoke('invoices:void', id, reason),
    getDayClose: (date) => ipcRenderer.invoke('invoices:getDayClose', date),
  },
  settings: {
    get: () => ipcRenderer.invoke('settings:get'),
    update: (partial) => ipcRenderer.invoke('settings:update', partial),
  },
  backup: {
    createNow: (targetDir) => ipcRenderer.invoke('backup:createNow', targetDir),
    chooseDir: () => ipcRenderer.invoke('backup:chooseDir'),
  },
  print: {
    cardHtml: (memberId, options) => ipcRenderer.invoke('print:cardHtml', memberId, options),
    receiptHtml: (invoiceId) => ipcRenderer.invoke('print:receiptHtml', invoiceId),
    printHtml: (html, widthMm) => ipcRenderer.invoke('print:printHtml', html, widthMm),
  },
};

contextBridge.exposeInMainWorld('api', api);
