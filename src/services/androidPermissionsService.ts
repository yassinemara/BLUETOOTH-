/**
 * Android & WebView Programmatic Permissions Service
 * Checks and requests runtime permissions safely for Bluetooth, Location,
 * Microphone, Camera, and Storage with clear Arabic feedback and zero crashes
 * when APIs or native Capacitor plugins are unavailable.
 */

export type AndroidPermissionType =
  | "bluetooth"
  | "location"
  | "microphone"
  | "camera"
  | "storage";

export type PermissionStateStatus =
  | "granted"
  | "prompt"
  | "denied"
  | "unsupported";

export interface PermissionCheckResult {
  permission: AndroidPermissionType;
  granted: boolean;
  state: PermissionStateStatus;
  messageAr: string;
  canRetry: boolean;
  isNativeAndroid: boolean;
  usingFallback?: boolean;
}

interface CapacitorLike {
  isNativePlatform?: () => boolean;
  getPlatform?: () => string;
  Plugins?: Record<string, Record<string, (...args: unknown[]) => Promise<unknown>>>;
}

function getCapacitor(): CapacitorLike | null {
  try {
    if (typeof window === "undefined") return null;
    const cap = (window as unknown as { Capacitor?: CapacitorLike }).Capacitor;
    return cap && typeof cap === "object" ? cap : null;
  } catch {
    return null;
  }
}

export function isCapacitorNative(): boolean {
  try {
    const cap = getCapacitor();
    if (!cap) return false;
    if (typeof cap.isNativePlatform === "function") {
      return Boolean(cap.isNativePlatform());
    }
    const platform = typeof cap.getPlatform === "function" ? cap.getPlatform() : "";
    return platform === "android" || platform === "ios";
  } catch {
    return false;
  }
}

export function isAndroidWebView(): boolean {
  try {
    if (typeof navigator === "undefined") return false;
    const ua = navigator.userAgent || "";
    const isAndroid = /android/i.test(ua);
    const isWv = /;\s*wv\)|Version\/[\d.]+.*Chrome\//i.test(ua);
    const cap = getCapacitor();
    const isCapAndroid =
      typeof cap?.getPlatform === "function" && cap.getPlatform() === "android";
    return Boolean(isCapAndroid || (isAndroid && isWv));
  } catch {
    return false;
  }
}

function getAndroidMajorVersion(): number | null {
  try {
    if (typeof navigator === "undefined") return null;
    const match = (navigator.userAgent || "").match(/Android\s+(\d+)/i);
    return match ? Number.parseInt(match[1], 10) : null;
  } catch {
    return null;
  }
}

function normalizePermissionError(err: unknown): { denied: boolean; message: string } {
  const errObj = err as { name?: string; message?: string; code?: number } | null;
  const name = (errObj?.name || "").toLowerCase();
  const msg = (errObj?.message || "").toLowerCase();
  const code = errObj?.code;

  const denied =
    name === "notallowederror" ||
    name === "permissiondeniederror" ||
    name === "securityerror" ||
    code === 1 ||
    msg.includes("denied") ||
    msg.includes("permission");

  return { denied, message: errObj?.message || "" };
}

async function queryBrowserPermission(
  name: "microphone" | "camera" | "geolocation"
): Promise<PermissionStateStatus | null> {
  try {
    if (typeof navigator === "undefined" || !navigator.permissions?.query) {
      return null;
    }
    const status = await navigator.permissions.query({
      name: name as PermissionName,
    });
    if (status.state === "granted" || status.state === "denied" || status.state === "prompt") {
      return status.state;
    }
    return null;
  } catch {
    return null;
  }
}

function stopMediaStreamTracks(stream: MediaStream | null | undefined): void {
  try {
    if (!stream) return;
    stream.getTracks().forEach((track) => {
      try {
        track.stop();
      } catch {
        // Ignore track stop errors
      }
    });
  } catch {
    // Ignore stream cleanup errors
  }
}

export async function checkPermission(
  permission: AndroidPermissionType
): Promise<PermissionCheckResult> {
  const isNativeAndroid = isCapacitorNative() || isAndroidWebView();

  try {
    switch (permission) {
      case "microphone": {
        if (typeof navigator === "undefined" || !navigator.mediaDevices?.getUserMedia) {
          return {
            permission,
            granted: false,
            state: "unsupported",
            messageAr: "واجهة الميكروفون غير مدعومة في هذا المتصفح أو إصدار WebView.",
            canRetry: false,
            isNativeAndroid,
          };
        }
        const state = await queryBrowserPermission("microphone");
        if (state === "granted") {
          return {
            permission,
            granted: true,
            state: "granted",
            messageAr: "تم منح إذن الميكروفون.",
            canRetry: true,
            isNativeAndroid,
          };
        }
        if (state === "denied") {
          return {
            permission,
            granted: false,
            state: "denied",
            messageAr:
              "تم رفض إذن الميكروفون. فعّله من إعدادات التطبيق > الأذونات لإرسال الرسائل الصوتية وإجراء المكالمات.",
            canRetry: true,
            isNativeAndroid,
          };
        }
        return {
          permission,
          granted: false,
          state: "prompt",
          messageAr: "سيتم طلب إذن الميكروفون عند التسجيل الصوتي أو بدء مكالمة.",
          canRetry: true,
          isNativeAndroid,
        };
      }

      case "camera": {
        if (typeof navigator === "undefined" || !navigator.mediaDevices?.getUserMedia) {
          return {
            permission,
            granted: false,
            state: "unsupported",
            messageAr: "الكاميرا غير مدعومة داخل هذه البيئة الحالية.",
            canRetry: false,
            isNativeAndroid,
          };
        }
        const state = await queryBrowserPermission("camera");
        if (state === "granted") {
          return {
            permission,
            granted: true,
            state: "granted",
            messageAr: "تم منح إذن الكاميرا.",
            canRetry: true,
            isNativeAndroid,
          };
        }
        if (state === "denied") {
          return {
            permission,
            granted: false,
            state: "denied",
            messageAr:
              "تم رفض إذن الكاميرا. فعّله من إعدادات التطبيق > الأذونات لمسح رمز QR أو التقاط الصور.",
            canRetry: true,
            isNativeAndroid,
          };
        }
        return {
          permission,
          granted: false,
          state: "prompt",
          messageAr: "سيتم طلب إذن الكاميرا عند مسح رمز QR أو مكالمة الفيديو.",
          canRetry: true,
          isNativeAndroid,
        };
      }

      case "location": {
        if (typeof navigator === "undefined" || !navigator.geolocation) {
          return {
            permission,
            granted: false,
            state: "unsupported",
            messageAr: "خدمة الموقع غير متاحة على هذا الجهاز.",
            canRetry: false,
            isNativeAndroid,
          };
        }
        const state = await queryBrowserPermission("geolocation");
        if (state === "granted") {
          return {
            permission,
            granted: true,
            state: "granted",
            messageAr: "تم منح إذن الموقع.",
            canRetry: true,
            isNativeAndroid,
          };
        }
        if (state === "denied") {
          return {
            permission,
            granted: false,
            state: "denied",
            messageAr:
              "تم رفض إذن الموقع. بعض إصدارات أندرويد (أقل من 12) تحتاجه للبحث عن أجهزة البلوتوث.",
            canRetry: true,
            isNativeAndroid,
          };
        }
        return {
          permission,
          granted: false,
          state: "prompt",
          messageAr: "قد يُطلب إذن الموقع للبحث عن أجهزة البلوتوث القريبة.",
          canRetry: true,
          isNativeAndroid,
        };
      }

      case "bluetooth": {
        const cap = getCapacitor();
        const nativeBle = cap?.Plugins?.BluetoothLe;
        if (nativeBle && typeof nativeBle.initialize === "function") {
          return {
            permission,
            granted: true,
            state: "prompt",
            messageAr: "إضافة البلوتوث الأصلية متاحة وسيتم طلب الإذن عند الفحص.",
            canRetry: true,
            isNativeAndroid,
          };
        }

        const webBt = (
          navigator as unknown as {
            bluetooth?: { getAvailability?: () => Promise<boolean> };
          }
        )?.bluetooth;

        if (!webBt) {
          return {
            permission,
            granted: false,
            state: "unsupported",
            messageAr: isNativeAndroid
              ? "متصفح WebView في أندرويد لا يدعم Web Bluetooth مباشرة. سيتم استخدام وضع الاقتران المحلي البديل (QR / الشبكة المحلية) بأمان."
              : "Web Bluetooth غير مدعوم في هذا المتصفح. يمكنك استخدام وضع الاقتران البديل عبر QR أو الكود.",
            canRetry: false,
            isNativeAndroid,
            usingFallback: true,
          };
        }

        if (typeof webBt.getAvailability === "function") {
          const available = await webBt.getAvailability().catch(() => true);
          if (!available) {
            return {
              permission,
              granted: false,
              state: "denied",
              messageAr: "البلوتوث متوقف أو غير متوفر على الجهاز. شغّل البلوتوث من شريط الإشعارات ثم حاول مجددًا.",
              canRetry: true,
              isNativeAndroid,
            };
          }
        }

        return {
          permission,
          granted: true,
          state: "prompt",
          messageAr: "البلوتوث متاح وجاهز لطلب الاتصال عند بدء الفحص.",
          canRetry: true,
          isNativeAndroid,
        };
      }

      case "storage": {
        const canLocalStorage = (() => {
          try {
            const key = "__bt_wa_perm_check__";
            localStorage.setItem(key, "1");
            localStorage.removeItem(key);
            return true;
          } catch {
            return false;
          }
        })();

        if (!canLocalStorage) {
          return {
            permission,
            granted: false,
            state: "denied",
            messageAr: "تعذر الوصول إلى التخزين المحلي للتطبيق. تأكد من توفر مساحة كافية على الجهاز.",
            canRetry: true,
            isNativeAndroid,
          };
        }

        let persisted = false;
        try {
          if (navigator.storage?.persisted) {
            persisted = await navigator.storage.persisted();
          }
        } catch {
          persisted = false;
        }

        return {
          permission,
          granted: true,
          state: "granted",
          messageAr: persisted
            ? "التخزين المحلي الدائم مفعّل وجاهز لحفظ المحادثات والوسائط."
            : "التخزين الداخلي للتطبيق متاح لحفظ المحادثات والملفات.",
          canRetry: true,
          isNativeAndroid,
        };
      }
    }
  } catch {
    return {
      permission,
      granted: false,
      state: "unsupported",
      messageAr: "تعذر التحقق من الإذن حاليًا، وسيعمل التطبيق بالوضع الآمن.",
      canRetry: true,
      isNativeAndroid,
      usingFallback: true,
    };
  }
}

export async function requestPermission(
  permission: AndroidPermissionType
): Promise<PermissionCheckResult> {
  const isNativeAndroid = isCapacitorNative() || isAndroidWebView();

  try {
    switch (permission) {
      case "microphone": {
        if (typeof navigator === "undefined" || !navigator.mediaDevices?.getUserMedia) {
          return {
            permission,
            granted: false,
            state: "unsupported",
            messageAr: "الميكروفون غير مدعوم على هذا الجهاز أو إصدار WebView الحالي.",
            canRetry: false,
            isNativeAndroid,
          };
        }
        try {
          const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
          stopMediaStreamTracks(stream);
          return {
            permission,
            granted: true,
            state: "granted",
            messageAr: "تم تفعيل إذن الميكروفون بنجاح.",
            canRetry: true,
            isNativeAndroid,
          };
        } catch (err) {
          const parsed = normalizePermissionError(err);
          return {
            permission,
            granted: false,
            state: parsed.denied ? "denied" : "unsupported",
            messageAr: parsed.denied
              ? "تم رفض إذن الميكروفون. افتح إعدادات أندرويد > التطبيقات > Bluetooth > الأذونات وفعّل الميكروفون."
              : "تعذر تشغيل الميكروفون الآن. تأكد أنه غير مستخدم بواسطة تطبيق آخر.",
            canRetry: true,
            isNativeAndroid,
          };
        }
      }

      case "camera": {
        if (typeof navigator === "undefined" || !navigator.mediaDevices?.getUserMedia) {
          return {
            permission,
            granted: false,
            state: "unsupported",
            messageAr: "الكاميرا غير مدعومة داخل هذه البيئة الحالية.",
            canRetry: false,
            isNativeAndroid,
          };
        }
        try {
          const stream = await navigator.mediaDevices.getUserMedia({
            video: { facingMode: { ideal: "environment" } },
          });
          stopMediaStreamTracks(stream);
          return {
            permission,
            granted: true,
            state: "granted",
            messageAr: "تم تفعيل إذن الكاميرا بنجاح.",
            canRetry: true,
            isNativeAndroid,
          };
        } catch (err) {
          const parsed = normalizePermissionError(err);
          return {
            permission,
            granted: false,
            state: parsed.denied ? "denied" : "unsupported",
            messageAr: parsed.denied
              ? "تم رفض إذن الكاميرا. افتح إعدادات التطبيق > الأذونات وفعّل الكاميرا لمسح QR أو التقاط الصور."
              : "تعذر تشغيل الكاميرا الآن. يمكنك استخدام إدخال الكود أو اختيار صورة من المعرض.",
            canRetry: true,
            isNativeAndroid,
            usingFallback: true,
          };
        }
      }

      case "location": {
        if (typeof navigator === "undefined" || !navigator.geolocation) {
          return {
            permission,
            granted: false,
            state: "unsupported",
            messageAr: "خدمة الموقع غير متاحة على هذا الجهاز.",
            canRetry: false,
            isNativeAndroid,
          };
        }
        return await new Promise<PermissionCheckResult>((resolve) => {
          let settled = false;
          const timer = setTimeout(() => {
            if (settled) return;
            settled = true;
            resolve({
              permission,
              granted: false,
              state: "prompt",
              messageAr: "انتهت مهلة تحديد الموقع. تأكد من تشغيل GPS إذا كنت تستخدم أندرويد 11 أو أقدم.",
              canRetry: true,
              isNativeAndroid,
            });
          }, 8000);

          try {
            navigator.geolocation.getCurrentPosition(
              () => {
                if (settled) return;
                settled = true;
                clearTimeout(timer);
                resolve({
                  permission,
                  granted: true,
                  state: "granted",
                  messageAr: "تم تفعيل إذن الموقع بنجاح.",
                  canRetry: true,
                  isNativeAndroid,
                });
              },
              (err) => {
                if (settled) return;
                settled = true;
                clearTimeout(timer);
                const parsed = normalizePermissionError(err);
                resolve({
                  permission,
                  granted: false,
                  state: parsed.denied ? "denied" : "prompt",
                  messageAr: parsed.denied
                    ? "تم رفض إذن الموقع. فعّله من إعدادات التطبيق للبحث عن أجهزة البلوتوث في أندرويد 11 وأقدم."
                    : "تعذر الحصول على الموقع حاليًا، تأكد من تشغيل GPS.",
                  canRetry: true,
                  isNativeAndroid,
                });
              },
              { enableHighAccuracy: false, timeout: 7000, maximumAge: 60000 }
            );
          } catch {
            clearTimeout(timer);
            resolve({
              permission,
              granted: false,
              state: "unsupported",
              messageAr: "تعذر طلب إذن الموقع في هذا المتصفح.",
              canRetry: false,
              isNativeAndroid,
            });
          }
        });
      }

      case "bluetooth": {
        const cap = getCapacitor();
        const nativeBle = cap?.Plugins?.BluetoothLe;
        if (nativeBle && typeof nativeBle.initialize === "function") {
          try {
            await nativeBle.initialize();
            if (typeof nativeBle.requestPermissions === "function") {
              await nativeBle.requestPermissions();
            }
            return {
              permission,
              granted: true,
              state: "granted",
              messageAr: "تم تفعيل صلاحيات البلوتوث الأصلية بنجاح.",
              canRetry: true,
              isNativeAndroid,
            };
          } catch (err) {
            const parsed = normalizePermissionError(err);
            return {
              permission,
              granted: false,
              state: parsed.denied ? "denied" : "unsupported",
              messageAr: parsed.denied
                ? "تم رفض صلاحيات البلوتوث (الأجهزة القريبة). فعّلها من إعدادات أندرويد > التطبيقات > الأذونات."
                : "تعذر تهيئة البلوتوث الأصلي. تأكد من تشغيل البلوتوث على الهاتف.",
              canRetry: true,
              isNativeAndroid,
              usingFallback: true,
            };
          }
        }

        // Android 11 or older may require Location for BLE discovery
        const androidVer = getAndroidMajorVersion();
        if (androidVer !== null && androidVer <= 11) {
          const loc = await checkPermission("location");
          if (loc.state === "denied") {
            return {
              permission,
              granted: false,
              state: "denied",
              messageAr:
                "أجهزة أندرويد 11 وأقدم تتطلب إذن الموقع للبحث عن أجهزة البلوتوث. فعّل إذن الموقع أولًا.",
              canRetry: true,
              isNativeAndroid,
              usingFallback: true,
            };
          }
        }

        return await checkPermission("bluetooth");
      }

      case "storage": {
        try {
          if (navigator.storage?.persist) {
            const persisted = await navigator.storage.persist();
            return {
              permission,
              granted: true,
              state: "granted",
              messageAr: persisted
                ? "تم تفعيل التخزين الدائم بنجاح لحماية رسائلك ووسائطك."
                : "التخزين المحلي متاح. على أندرويد 13+ يطلب النظام إذن الصور والصوتيات تلقائيًا عند اختيار ملف.",
              canRetry: true,
              isNativeAndroid,
            };
          }
        } catch {
          // Ignore persist errors
        }
        return await checkPermission("storage");
      }
    }
  } catch {
    return {
      permission,
      granted: false,
      state: "unsupported",
      messageAr: "حدث خطأ غير متوقع أثناء طلب الإذن. يمكنك المتابعة بالوضع البديل.",
      canRetry: true,
      isNativeAndroid,
      usingFallback: true,
    };
  }
}

export async function requestMultiplePermissions(
  permissions: AndroidPermissionType[]
): Promise<Record<AndroidPermissionType, PermissionCheckResult>> {
  const results = {} as Record<AndroidPermissionType, PermissionCheckResult>;
  for (const perm of permissions) {
    results[perm] = await requestPermission(perm);
  }
  return results;
}

export const androidPermissionsService = {
  isCapacitorNative,
  isAndroidWebView,
  checkPermission,
  requestPermission,
  requestMultiplePermissions,
};
