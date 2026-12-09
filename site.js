const packagePath = /^downloads\/[a-z\d_-][a-z\d._-]*\.([a-z\d]+)$/i;
const testFlightLink = /^https:\/\/testflight\.apple\.com\/join\/[a-z\d]+$/i;
const gofileShare = /^https:\/\/gofile\.io\/d\/[a-z\d]+$/i;
const sha256 = /^[a-f\d]{64}$/;
const platformFormats = {
  windows: {
    exe: ['application/vnd.microsoft.portable-executable', 'application/x-msdownload', 'application/x-msdos-program', 'application/x-msdos-executable'],
    msi: ['application/x-msi', 'application/x-msdownload', 'application/x-ms-installer'],
    msix: ['application/msix', 'application/vnd.ms-appx'],
    zip: ['application/zip', 'application/x-zip-compressed'],
  },
  android: { apk: ['application/vnd.android.package-archive'] },
  macos: {
    dmg: ['application/x-apple-diskimage'],
    pkg: ['application/vnd.apple.installer+xml', 'application/x-xar'],
    zip: ['application/zip', 'application/x-zip-compressed'],
  },
};
const byteSize = new Intl.NumberFormat('zh-CN', { maximumFractionDigits: 1 });

function setInstallStatus(card, message) {
  card.querySelector('[data-package-status]').textContent = message;
}

async function showInstallPackage(card, release) {
  const entry = release[card.dataset.package];
  if (entry == null) {
    setInstallStatus(card, '未发布');
    return;
  }
  const extension = typeof entry.path === 'string' ? entry.path.match(packagePath)?.[1]?.toLowerCase() : undefined;
  const formats = platformFormats[card.dataset.package];
  if (!extension || !Object.hasOwn(formats, extension) ||
      typeof entry.version !== 'string' || !entry.version.trim() || entry.version.length > 64 ||
      (entry.bytes != null && (!Number.isSafeInteger(entry.bytes) || entry.bytes <= 0))) {
    setInstallStatus(card, '安装包暂不可用');
    return;
  }

  let size = entry.bytes;
  let direct = false;
  const packageCheck = new AbortController();
  const checkDeadline = setTimeout(() => packageCheck.abort(), 3000);
  try {
    const response = await fetch(entry.path, { method: 'HEAD', redirect: 'error', signal: packageCheck.signal });
    const type = (response.headers.get('content-type') ?? '').split(';', 1)[0].trim().toLowerCase();
    const length = Number(response.headers.get('content-length'));
    direct = response.ok && (type === 'application/octet-stream' || formats[extension].includes(type)) &&
      Number.isSafeInteger(length) && length > 0 && (entry.bytes == null || entry.bytes === length);
    if (direct) size = length;
  } catch {
    // A slow CDN check should not hide a versioned package in the release manifest.
    direct = packageCheck.signal.aborted && Number.isSafeInteger(size) &&
      typeof entry.sha256 === 'string' && sha256.test(entry.sha256);
  } finally {
    clearTimeout(checkDeadline);
  }
  const share = card.dataset.package === 'android' && typeof entry.fallback === 'string' &&
    gofileShare.test(entry.fallback) && Number.isSafeInteger(size);
  if (!direct && !share) {
    setInstallStatus(card, '安装包暂不可用');
    return;
  }

  card.dataset.available = '';
  setInstallStatus(card, entry.channel === 'beta' ? '邀请内测' : '可下载');
  const meta = card.querySelector('[data-package-meta]');
  meta.textContent = `${entry.version} · ${extension.toUpperCase()} · ${byteSize.format(size / 1024 ** 2)} MiB`;
  meta.hidden = false;

  if (typeof entry.compatibility === 'string' && entry.compatibility.trim()) {
    const compatibility = card.querySelector('[data-package-compatibility]');
    compatibility.textContent = entry.compatibility;
    compatibility.hidden = false;
  }
  if (typeof entry.sha256 === 'string' && sha256.test(entry.sha256)) {
    const checksum = card.querySelector('[data-package-checksum]');
    checksum.querySelector('code').textContent = `SHA-256 ${entry.sha256}`;
    checksum.hidden = false;
  }

  const download = card.querySelector('[data-package-download]');
  if (direct) {
    download.href = entry.path;
  } else {
    download.href = entry.fallback;
    download.removeAttribute('download');
    download.textContent = '通过 Gofile 下载 Android 安装包';
  }
  download.hidden = false;
}

async function loadRelease() {
  const cards = document.querySelectorAll('[data-package]');
  try {
    const response = await fetch('./release.json', { cache: 'no-store' });
    if (!response.ok) throw new Error('Release manifest unavailable');
    const release = await response.json();
    if (!release || typeof release !== 'object') throw new Error('Invalid release manifest');

    if (typeof release.ios === 'string' && testFlightLink.test(release.ios)) {
      for (const section of document.querySelectorAll('[data-ios-availability]')) {
        const download = section.querySelector('[data-ios-download]');
        download.href = release.ios;
        download.hidden = false;
        section.hidden = false;
      }
    }
    await Promise.all([...cards].map(card => showInstallPackage(card, release)));
  } catch {
    for (const card of cards) setInstallStatus(card, '暂时无法获取发布状态');
  }
}

loadRelease();
