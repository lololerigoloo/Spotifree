const { dominantColor } = require('../services/cover-color');
test('La dominante privilégie les pixels colorés et reste sombre', () => {
    const color = dominantColor([255, 255, 255, 255, 220, 52, 14, 255, 205, 40, 11, 255, 10, 30, 240, 255]);
    const [r, g, b] = color
        .slice(1)
        .match(/../g)
        .map((n) => parseInt(n, 16));
    expect(r).toBeGreaterThan(g);
    expect(r).toBeGreaterThan(b);
    expect(r).toBeLessThan(150);
    expect(dominantColor([15, 20, 90, 0])).toBe('#384456');
});
