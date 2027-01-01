import { app, BrowserWindow } from 'electron';
import path from 'node:path';
import fs from 'node:fs';
import { openDatabase } from './db/database';
import { GymService } from './services/gymService';
import { registerIpcHandlers } from './ipc/registerHandlers';

let mainWindow: BrowserWindow | null = null;

function createWindow(): void {
  mainWindow = new BrowserWindow({
    width: 1360,
    height: 860,
    minWidth: 1080,
    minHeight: 700,
    title: 'OTTS Gym Pro — تسيير قاعة الرياضة',
    backgroundColor: '#18181b',
    webPreferences: {
      preload: path.join(__dirname, '../preload/index.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });

  mainWindow.setMenuBarVisibility(false);

<<<<<<< HEAD
  if (process.env.VITE_DEV_SERVER_URL) {
    mainWindow.loadURL(process.env.VITE_DEV_SERVER_URL);
=======
  const devServerUrl = process.env.VITE_DEV_SERVER_URL || (!app.isPackaged ? 'http://127.0.0.1:3000' : '');
  if (devServerUrl) {
    mainWindow.loadURL(devServerUrl);
>>>>>>> 5f0c3ac (Initial commit)
  } else {
    mainWindow.loadFile(path.join(__dirname, '../../dist/index.html'));
  }

  mainWindow.on('closed', () => {
    mainWindow = null;
  });
}

app.whenReady().then(() => {
  const userDataDir = app.getPath('userData');
  const dbPath = path.join(userDataDir, 'otts-gym.db');
  const defaultBackupDir = path.join(userDataDir, 'backups');
  fs.mkdirSync(defaultBackupDir, { recursive: true });

  const db = openDatabase(dbPath);
  const service = new GymService(db);
  registerIpcHandlers(db, service, defaultBackupDir);

  createWindow();

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});
