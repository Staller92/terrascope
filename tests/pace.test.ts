import { describe, expect, it } from 'vitest';
import { createPace } from '../src/view/pace';

/* телефон: сколько длится кадр при такой чёткости */
const run = (cost: (scale: number) => number, frames = 2000, floor = 0.5) => {
  const seen: number[] = [],
    p = createPace(
      (v) => seen.push(v),
      () => floor,
    );
  for (let i = 0; i < frames; i++) p.frame(cost(p.scale) + (i % 17 ? 0 : 40));
  return { scale: p.scale, seen };
};
describe('чёткость и темп', () => {
  it('быстрый телефон: ничего не трогаем, даже если бывают заминки', () => {
    expect(run(() => 16.7).seen).toEqual([]);
  });
  it('слабый телефон: убавляем, пока не станет плавно, и останавливаемся', () => {
    const q = run((k) => 38 * k * k);
    expect(38 * q.scale ** 2).toBeLessThan(24.5);
    expect(q.seen.length).toBeLessThan(4);
  });
  it('телефон бережёт батарею и даёт 30 кадров: чёткость возвращается и больше не дёргается', () => {
    const q = run(() => 33.3);
    expect(q.scale).toBe(1);
    expect(q.seen).toEqual([0.82, 1]);
  });
  it('ниже предела не опускаемся', () => {
    expect(run((k) => 300 * k * k * 0.8, 3000, 0.5).scale).toBeGreaterThanOrEqual(0.5);
  });
  it('свёрнутое окно не считается', () => {
    const p = createPace(
      () => expect.fail('поменяли чёткость'),
      () => 0.5,
    );
    for (let i = 0; i < 500; i++) p.frame(i % 2 ? 900 : 16);
  });
});
