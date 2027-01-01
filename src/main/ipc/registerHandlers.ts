import { BrowserWindow, dialog, ipcMain } from 'electron';
import path from 'node:path';
import fs from 'node:fs';
import type Database from 'better-sqlite3';
import { GymService } from '../services/gymService';
import { buildMemberCardHtml, buildThermalReceiptHtml } from '../services/printTemplates';
import type {
  AppSettings,
  CreatePosSaleInput,
  Plan,
  Product,
  RenewSubscriptionInput,
  User,
  UserRole,
} from '../../shared/types';

export function registerIpcHandlers(db: Database.Database, service: GymService, defaultBackupDir: string): void {
  let currentUser: User | null = null;

  const requireAuth = (): User => {
    if (!currentUser) throw new Error('يجب تسجيل الدخول أولاً');
    return currentUser;
  };

  const requireAdmin = (): User => {
    const u = requireAuth();
    if (u.role !== 'admin') throw new Error('هذا الإجراء متاح للمدير فقط');
    return u;
  };

  // Auth
  ipcMain.handle('auth:getUsers', () => service.getUsers());
  ipcMain.handle('auth:getSession', () => currentUser);
  ipcMain.handle('auth:login', (_e, userId: number, pin: string) => {
    const user = service.verifyLogin(userId, pin);
    if (!user) return { ok: false, error: 'الرمز السري غير صحيح' };
    currentUser = user;
    return { ok: true, user };
  });
  ipcMain.handle('auth:logout', () => {
    currentUser = null;
  });
  ipcMain.handle('auth:createUser', (_e, data: { name: string; role: UserRole; pin: string }) => {
    requireAdmin();
    return service.createUser(data);
  });
  ipcMain.handle('auth:updateUser', (_e, data: { id: number; name: string; role: UserRole; active: number; pin?: string }) => {
    requireAdmin();
    return service.updateUser(data);
  });

  // Dashboard
  ipcMain.handle('dashboard:getSummary', () => {
    requireAuth();
    return service.getDashboardSummary();
  });

  // Check-in (Entry-only)
  ipcMain.handle('checkin:scan', (_e, code: string) => {
    requireAuth();
    return service.scanCheckIn(code);
  });
  ipcMain.handle('checkin:voidVisit', (_e, visitId: number, reason: string) => {
    return service.voidVisit(visitId, requireAdmin(), reason);
  });
  ipcMain.handle('checkin:listRecent', (_e, limit?: number) => {
    requireAuth();
    return service.listRecentVisits(limit ?? 25);
  });

  // Members
  ipcMain.handle('members:list', (_e, filter?: { search?: string; status?: 'all' | 'active' | 'expired' }) => {
    requireAuth();
    return service.listMembers(filter);
  });
  ipcMain.handle('members:get', (_e, id: number) => {
    requireAuth();
    return service.getMemberDetail(id);
  });
  ipcMain.handle('members:create', (_e, data: { full_name: string; phone?: string; photo_path?: string | null }) => {
    requireAuth();
    return service.createMember(data);
  });
  ipcMain.handle(
    'members:update',
    (_e, data: { id: number; full_name: string; phone?: string; photo_path?: string | null; archived?: number }) => {
      requireAuth();
      return service.updateMember(data);
    }
  );
  ipcMain.handle('members:regenerateCode', (_e, id: number) => {
    requireAdmin();
    return service.regenerateMemberCode(id);
  });
  ipcMain.handle('members:settleCredit', (_e, memberId: number, amount: number) => {
    return service.settleMemberCredit(memberId, amount, requireAuth());
  });

  // Plans
  ipcMain.handle('plans:list', (_e, includeInactive?: boolean) => {
    requireAuth();
    return service.listPlans(Boolean(includeInactive));
  });
  ipcMain.handle('plans:create', (_e, data: Omit<Plan, 'id' | 'active'>) => {
    requireAdmin();
    return service.createPlan(data);
  });
  ipcMain.handle('plans:update', (_e, data: Plan) => {
    requireAdmin();
    return service.updatePlan(data);
  });

  // Subscriptions
  ipcMain.handle('subscriptions:renew', (_e, input: RenewSubscriptionInput) => {
    return service.renewSubscription(input, requireAuth());
  });
<<<<<<< HEAD
=======
  ipcMain.handle('subscriptions:extendEndDate', (_e, subscriptionId: number, newEndsOn: string) => {
    requireAuth();
    return service.extendSubscriptionEndDate(subscriptionId, newEndsOn);
  });
  ipcMain.handle('subscriptions:transfer', (_e, subscriptionId: number, toMemberId: number) => {
    requireAdmin();
    return service.transferSubscription(subscriptionId, toMemberId);
  });
>>>>>>> 5f0c3ac (Initial commit)

  // Products & Stock
  ipcMain.handle('products:list', (_e, includeInactive?: boolean) => {
    requireAuth();
    return service.listProducts(Boolean(includeInactive));
  });
  ipcMain.handle(
    'products:create',
    (_e, data: Omit<Product, 'id' | 'active' | 'stock_qty'> & { initial_stock?: number }) => {
      requireAdmin();
      return service.createProduct(data);
    }
  );
  ipcMain.handle('products:update', (_e, data: Omit<Product, 'stock_qty'>) => {
    requireAdmin();
    return service.updateProduct(data);
  });
  ipcMain.handle('products:addStockMove', (_e, data: { product_id: number; qty: number; reason: 'purchase' | 'adjust' }) => {
    requireAuth();
    return service.addStockMove(data);
  });
  ipcMain.handle('products:getByBarcode', (_e, barcode: string) => {
    requireAuth();
    return service.getProductByBarcode(barcode);
  });

  // POS
  ipcMain.handle('pos:createSale', (_e, input: CreatePosSaleInput) => {
    return service.createPosSale(input, requireAuth());
  });

  // Invoices
  ipcMain.handle('invoices:list', (_e, date?: string) => {
    requireAuth();
    return service.listInvoices(date);
  });
  ipcMain.handle('invoices:get', (_e, id: number) => {
    requireAuth();
    return service.getInvoice(id);
  });
  ipcMain.handle('invoices:void', (_e, id: number, reason: string) => {
    return service.voidInvoice(id, requireAdmin(), reason);
  });
  ipcMain.handle('invoices:getDayClose', (_e, date?: string) => {
    requireAuth();
    return service.getDayClose(date);
  });

  // Settings
  ipcMain.handle('settings:get', () => {
    requireAuth();
    return service.getSettings();
  });
  ipcMain.handle('settings:update', (_e, partial: Partial<AppSettings>) => {
    requireAdmin();
    return service.updateSettings(partial);
  });

  // Backup (SQLite native backup API)
  ipcMain.handle('backup:chooseDir', async () => {
    requireAdmin();
    const res = await dialog.showOpenDialog({
      properties: ['openDirectory', 'createDirectory'],
      title: 'اختر مجلد النسخ الاحتياطي (USB أو قرص ثانٍ)',
    });
    if (res.canceled || !res.filePaths[0]) return null;
    return res.filePaths[0];
  });
  ipcMain.handle('backup:createNow', async (_e, targetDir?: string) => {
    requireAuth();
    const settings = service.getSettings();
    const dir = targetDir || settings.backup_dir || defaultBackupDir;
    fs.mkdirSync(dir, { recursive: true });
    const stamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
    const outPath = path.join(dir, `otts-gym-backup-${stamp}.db`);
    await db.backup(outPath);
    return { path: outPath, created_at: new Date().toISOString() };
  });

  // Printing (Card 85.6x54mm & Thermal Receipt 80mm)
  ipcMain.handle(
    'print:cardHtml',
    async (_e, memberId: number, options?: { theme?: 'dark' | 'light'; tierLabel?: string }) => {
      requireAuth();
      const detail = service.getMemberDetail(memberId);
      if (!detail) throw new Error('المشترك غير موجود');
      return buildMemberCardHtml(detail.member, service.getSettings(), options);
    }
  );
  ipcMain.handle('print:receiptHtml', (_e, invoiceId: number) => {
    requireAuth();
    const inv = service.getInvoice(invoiceId);
    if (!inv) throw new Error('الفاتورة غير موجودة');
    return buildThermalReceiptHtml(inv, service.getSettings());
  });
<<<<<<< HEAD
  ipcMain.handle('print:printHtml', async (_e, html: string) => {
=======
  ipcMain.handle('print:printHtml', async (_e, html: string, _widthMm?: number) => {
>>>>>>> 5f0c3ac (Initial commit)
    requireAuth();
    const settings = service.getSettings();
    const win = new BrowserWindow({
      show: false,
      webPreferences: { contextIsolation: true, nodeIntegration: false, sandbox: true },
    });
    await win.loadURL(`data:text/html;charset=utf-8,${encodeURIComponent(html)}`);
    await new Promise<void>((resolve, reject) => {
      win.webContents.print(
        {
          silent: Boolean(settings.printer_name),
          deviceName: settings.printer_name || undefined,
          printBackground: true,
        },
        (success, failureReason) => {
          win.close();
          if (!success && failureReason && failureReason !== 'cancelled') {
            reject(new Error(`خطأ في الطباعة: ${failureReason}`));
          } else {
            resolve();
          }
        }
      );
    });
  });
}
