/** Bounded presentation-only debris: no simulation, random stream or pool mutation. */
export function drawCoreRupture(c: CanvasRenderingContext2D, x: number, y: number, age: number, reduced: boolean): void {
  if (age <= 0 || age >= 1.6 || reduced) return;
  c.save(); c.translate(x, y);
  const fade = Math.max(0, 1 - age / 1.6);
  c.strokeStyle = '#ffb574'; c.lineWidth = 6 * fade; c.globalAlpha = fade * .8;
  c.beginPath(); c.arc(0, 0, 30 + 270 * age, 0, Math.PI * 2); c.stroke();
  c.strokeStyle = '#de674d'; c.lineWidth = 2; c.globalAlpha = fade * .45;
  c.beginPath(); c.arc(0, 0, 22 + 190 * age, 0, Math.PI * 2); c.stroke();
  for (let i = 0; i < 32; i++) {
    const angle = i * 2.399963, speed = 70 + (i * 37 % 150);
    const distance = 22 + speed * age * (1 - age * .2);
    const px = Math.cos(angle) * distance, py = Math.sin(angle) * distance + 55 * age * age;
    c.globalAlpha = fade * (i % 3 === 0 ? .85 : .65);
    c.fillStyle = i % 3 === 0 ? '#ffd09a' : i % 3 === 1 ? '#dc714d' : '#6b7971';
    c.save(); c.translate(px, py); c.rotate(angle + age * (i % 2 ? 4 : -3));
    c.fillRect(-3, -2, i % 3 === 2 ? 10 : 5, i % 3 === 2 ? 6 : 3); c.restore();
  }
  for (let i = 0; i < 9; i++) {
    c.globalAlpha = fade * .24; c.fillStyle = '#131c21';
    c.beginPath(); c.arc(Math.sin(i * 5.7) * (15 + age * 37), -age * (30 + i * 6), 12 + age * 20, 0, Math.PI * 2); c.fill();
  }
  c.restore();
}
