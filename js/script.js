const $ = id => document.getElementById(id);
const canvas = $('canvas');
let content = '';   // text encoded in the current preview
let active = false; // live updates start after the first Generate
let timer;

const escapeWifi = value => value.replace(/([\\;,:"])/g, '\\$1');
const value = id => $(id).value.trim();

// Each builder returns the string to encode, or throws a readable message.
const builders = {
  url() {
    let text = value('url');
    if (!text) throw Error('Enter a website URL.');
    if (!/^[a-z][a-z\d+.-]*:\/\//i.test(text)) text = 'https://' + text;
    let url;
    try { url = new URL(text); } catch { throw Error('That URL is not valid. Try https://example.com'); }
    if (!/^https?:$/.test(url.protocol) || !url.hostname.includes('.') || /\s/.test(text))
      throw Error('That URL is not valid. Try https://example.com');
    return url.href;
  },
  text() {
    if (!value('text')) throw Error('Enter some text.');
    return $('text').value;
  },
  email() {
    if (!/^[^\s@?&]+@[^\s@?&]+\.[^\s@?&]{2,}$/.test(value('email'))) throw Error('Enter a valid email address, like name@example.com');
    return 'mailto:' + value('email');
  },
  phone() {
    const digits = value('phone').replace(/[\s().-]/g, '');
    if (!/^\+?\d{3,15}$/.test(digits)) throw Error('Enter a phone number with 3 to 15 digits.');
    return 'tel:' + digits;
  },
  wifi() {
    const type = $('security').value, password = $('password').value;
    if (!value('ssid')) throw Error('Enter the network name.');
    if (type !== 'nopass' && !password) throw Error('Enter the Wi-Fi password, or set Security to None.');
    const pass = type === 'nopass' ? '' : `P:${escapeWifi(password)};`;
    return `WIFI:T:${type};S:${escapeWifi($('ssid').value)};${pass}${$('hiddenNet').checked ? 'H:true;' : ''};`;
  }
};

function luminance(hex) {
  const [r, g, b] = [1, 3, 5].map(i => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function clearPreview(message = '') {
  content = '';
  canvas.hidden = true;
  $('empty').hidden = false;
  $('download').disabled = $('copy').disabled = true;
  $('error').textContent = message;
  $('warn').textContent = '';
}

function render() {
  try {
    const text = builders[$('type').value]();
    const size = Number($('size').value), margin = Math.round(size * 0.08);
    const fg = $('fg').value, bg = $('bg').value;
    const holder = document.createElement('div');
    try {
      new QRCode(holder, { text, width: size - margin * 2, height: size - margin * 2,
        colorDark: fg, colorLight: bg, correctLevel: QRCode.CorrectLevel[$('level').value] });
    } catch {
      throw Error('This content is too long. Shorten it or lower error correction.');
    }
    canvas.width = canvas.height = size;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, size, size);
    ctx.drawImage(holder.querySelector('canvas'), margin, margin);
    content = text;
    canvas.hidden = false;
    $('empty').hidden = true;
    $('download').disabled = $('copy').disabled = false;
    $('error').textContent = '';
    const light = luminance(bg), dark = luminance(fg);
    $('warn').textContent = (light + 0.05) / (dark + 0.05) < 4
      ? 'This may not scan. Use a dark code on a light background.' : '';
  } catch (error) {
    clearPreview(error.message);
  }
}

function schedule() {
  $('sizeOut').textContent = $('size').value;
  if (!active) return;
  document.body.classList.add('busy');
  clearTimeout(timer);
  timer = setTimeout(() => { render(); document.body.classList.remove('busy'); }, 250);
}

function toast(message) {
  $('toast').textContent = message;
  $('toast').classList.add('show');
  setTimeout(() => $('toast').classList.remove('show'), 2200);
}

function showFields() {
  document.querySelectorAll('[data-for]').forEach(el => el.hidden = el.dataset.for !== $('type').value);
}

$('type').addEventListener('change', () => { showFields(); active = false; clearTimeout(timer); document.body.classList.remove('busy'); clearPreview(); });
document.querySelector('.card').addEventListener('input', event => {
  if (!['type', 'show'].includes(event.target.id)) schedule();
});
$('show').addEventListener('change', () => $('password').type = $('show').checked ? 'text' : 'password');

$('generate').addEventListener('click', () => { active = true; schedule(); });

$('random').addEventListener('click', () => {
  const channel = (min, range) => Math.floor(min + Math.random() * range).toString(16).padStart(2, '0');
  const color = (min, range) => '#' + [1, 2, 3].map(() => channel(min, range)).join('');
  $('fg').value = color(0, 100);
  $('bg').value = color(225, 31);
  schedule();
});

$('reset').addEventListener('click', () => {
  document.querySelectorAll('input, textarea, select').forEach(el => {
    if (el.type === 'checkbox') el.checked = false;
    else if (el.tagName === 'SELECT') el.selectedIndex = [...el.options].findIndex(o => o.defaultSelected) > 0 ? [...el.options].findIndex(o => o.defaultSelected) : 0;
    else el.value = el.defaultValue;
  });
  $('password').type = 'password';
  $('sizeOut').textContent = $('size').value;
  active = false;
  clearTimeout(timer);
  document.body.classList.remove('busy');
  showFields();
  clearPreview();
});

$('download').addEventListener('click', () => {
  const link = document.createElement('a');
  link.download = `quickqr-${$('type').value}-${canvas.width}px.png`;
  link.href = canvas.toDataURL('image/png');
  link.click();
  toast('PNG downloaded');
});

$('copy').addEventListener('click', async () => {
  try {
    await navigator.clipboard.writeText(content);
  } catch {
    const area = document.createElement('textarea');
    area.value = content;
    document.body.append(area);
    area.select();
    const copied = document.execCommand('copy');
    area.remove();
    if (!copied) return toast('Copy failed');
  }
  toast('Content copied');
});

$('year').textContent = new Date().getFullYear();
showFields();
