import { CARDS, RARITIES, type CardCondition } from '../config/cards';
import { createRunModifiers } from '../config/balance';

export class CardDraft {
  readonly modifiers = createRunModifiers();
  readonly stacks = new Uint16Array(CARDS.length);
  readonly choices: number[] = [-1, -1, -1];
  active = false;
  rerolls = 0;
  revision = 0;
  private readonly eligible: number[] = Array(CARDS.length).fill(-1);
  constructor(private readonly random: () => number = Math.random) {}
  open(allowed: (condition: CardCondition) => boolean): void {
    let count = 0;
    for (let i = 0; i < CARDS.length; i++) if (this.stacks[i] < CARDS[i].maxStacks && allowed(CARDS[i].condition)) this.eligible[count++] = i;
    // Unlimited common economy/core/magnet cards guarantee three eligible choices.
    for (let slot = 0; slot < 3; slot++) {
      let weight = 0;
      for (let j = 0; j < count; j++) weight += RARITIES[CARDS[this.eligible[j]].rarity].weight;
      let roll = this.random() * weight, index = count - 1;
      for (let j = 0; j < count; j++) {
        roll -= RARITIES[CARDS[this.eligible[j]].rarity].weight;
        if (roll < 0) { index = j; break; }
      }
      this.choices[slot] = this.eligible[index];
      this.eligible[index] = this.eligible[--count];
    }
    this.active = true; this.revision++;
  }
  choose(slot: number): number {
    if (!this.active || !Number.isInteger(slot) || slot < 0 || slot > 2) return -1;
    const index = this.choices[slot], card = CARDS[index];
    this.active = false; this.stacks[index]++;
    if (card.modifier === 'iceExplosion') this.modifiers.iceExplosion = true;
    else if (card.modifier === 'coreHealth') this.modifiers.coreHealth *= 1 + card.amount;
    else this.modifiers[card.modifier] += card.amount;
    return index;
  }
  reset(): void {
    Object.assign(this.modifiers, createRunModifiers()); this.stacks.fill(0); this.choices.fill(-1);
    this.active = false; this.rerolls = 0; this.revision++;
  }
}
