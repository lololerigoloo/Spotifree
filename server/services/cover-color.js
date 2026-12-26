const { execFile } = require('node:child_process');
const run = require('node:util').promisify(execFile);
const fallback = '#384456';
/* eslint-disable no-magic-numbers */
// Regrouper les pixels de teinte voisine. Un fond gris ou des reflets blancs
// ne doivent pas effacer le caractère d'une pochette très contrastée.
function dominantColor(pixels) {
    const bins = Array.from({ length: 12 }, () => ({ weight: 0, rgb: [0, 0, 0] }));
    let brightness = 0,
        count = 0;
    for (let i = 0; i < pixels.length; i += 4) {
        if (pixels[i + 3] < 128) continue;
        const r = pixels[i],
            g = pixels[i + 1],
            b = pixels[i + 2];
        const hi = Math.max(r, g, b),
            lo = Math.min(r, g, b),
            delta = hi - lo;
        brightness += (hi + lo) / 2;
        count++;
        if (delta < 22 || hi < 42 || lo > 210) continue;
        const hue = hi === r ? (g - b) / delta : hi === g ? 2 + (b - r) / delta : 4 + (r - g) / delta;
        const bin = bins[(Math.round(hue * 2) + 12) % 12];
        const weight = (delta * delta) / (hi * 120);
        bin.weight += weight;
        bin.rgb[0] += r * weight;
        bin.rgb[1] += g * weight;
        bin.rgb[2] += b * weight;
    }
    if (!count) return fallback;
    const best = bins.reduce((a, b) => (a.weight > b.weight ? a : b));
    const gray = 55 + (brightness / count) * 0.18;
    const rgb =
        best.weight < count * 0.035
            ? [gray, gray, gray + 3]
            : best.rgb.map((channel) => Math.min(147, 6 + (channel / best.weight) * 0.62));
    return '#' + rgb.map((n) => Math.round(n).toString(16).padStart(2, '0')).join('');
}

/* eslint-enable no-magic-numbers */
async function coverColor(filename) {
    const { stdout } = await run(
        'ffmpeg',
        [
            '-v',
            'error',
            '-threads',
            '1',
            '-f',
            'image2pipe',
            '-c:v',
            'mjpeg',
            '-i',
            filename,
            '-frames:v',
            '1',
            '-filter_threads',
            '1',
            '-vf',
            'scale=32:32',
            '-pix_fmt',
            'rgba',
            '-f',
            'rawvideo',
            'pipe:1',
        ],
        { encoding: 'buffer', timeout: 10000 }
    );
    if (!stdout.length) throw new Error('Pochette illisible');
    return dominantColor(stdout);
}
module.exports = { coverColor, dominantColor };
