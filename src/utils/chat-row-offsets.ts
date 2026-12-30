export class ChatRowOffsets {
	private readonly indices = new Map<string, number>();
	private readonly heights: Float64Array;
	private readonly sums: Float64Array;
	private readonly searchBit: number;

	constructor(rows: readonly { key: string; height: number }[]) {
		this.heights = new Float64Array(rows.length);
		this.sums = new Float64Array(rows.length + 1);
		this.searchBit = 2 ** Math.floor(Math.log2(Math.max(1, rows.length)));
		for (const [index, row] of rows.entries()) {
			this.indices.set(row.key, index);
			this.heights[index] = row.height;
			const slot = index + 1;
			this.sums[slot] += row.height;
			const parent = slot + (slot & -slot);
			if (parent < this.sums.length) this.sums[parent] += this.sums[slot];
		}
	}

	heightBefore(index: number): number {
		let sum = 0;
		for (let slot = index; slot > 0; slot -= slot & -slot) sum += this.sums[slot];
		return sum;
	}

	heightAt(index: number): number {
		return this.heights[index];
	}

	indexAt(offset: number): number {
		let index = 0;
		for (let bit = this.searchBit; bit > 0; bit >>= 1) {
			const next = index + bit;
			if (next < this.sums.length && this.sums[next] <= offset) {
				index = next;
				offset -= this.sums[next];
			}
		}
		return index;
	}

	update(key: string, height: number): void {
		const index = this.indices.get(key);
		if (index === undefined) return;
		const delta = height - this.heights[index];
		if (!delta) return;
		this.heights[index] = height;
		for (let slot = index + 1; slot < this.sums.length; slot += slot & -slot) this.sums[slot] += delta;
	}
}
