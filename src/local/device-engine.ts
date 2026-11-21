/** TIVO — honest device profile. Unknown values stay null (never invented). */
export interface DeviceProfile { online: boolean; cpuCores: number | null; memoryGb: number | null; storageQuotaMb: number | null; storageUsedMb: number | null; webgpu: boolean }
export async function profileDevice(): Promise<DeviceProfile> {
  const nav: any = typeof navigator !== "undefined" ? navigator : {};
  let quota: number | null = null, used: number | null = null;
  try { const e = await nav.storage?.estimate?.(); if (e) { quota = e.quota ? Math.round(e.quota / 1048576) : null; used = e.usage != null ? Math.round(e.usage / 1048576) : null; } } catch { /* unavailable */ }
  return { online: nav.onLine ?? false, cpuCores: nav.hardwareConcurrency ?? null, memoryGb: nav.deviceMemory ?? null, storageQuotaMb: quota, storageUsedMb: used, webgpu: !!nav.gpu };
}
