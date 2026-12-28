import { Notification } from 'electron';

/**
 * Native OS desktop notifications (Windows Toast, Linux libnotify, macOS Notification Center)
 * using TeleDrive branding — zero in-app notification center.
 */
export class DesktopNotificationService {
  private readonly iconPath: string;

  constructor(iconPath: string) {
    this.iconPath = iconPath;
  }

  notify(title: string, body: string): void {
    if (!Notification.isSupported()) return;
    new Notification({
      title,
      body,
      icon: this.iconPath,
    }).show();
  }
}
