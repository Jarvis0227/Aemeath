import assert from "node:assert/strict";
import test from "node:test";
import { compressCommentImage, fitCommentImage } from "./comment-images";

test("landscape, portrait and extreme ratios fit both limits without upscaling", () => {
	assert.deepEqual(fitCommentImage(1920, 1080), { width: 1280, height: 720 });
	assert.deepEqual(fitCommentImage(1080, 1920), { width: 540, height: 960 });
	assert.deepEqual(fitCommentImage(320, 180), { width: 320, height: 180 });
	assert.deepEqual(fitCommentImage(4000, 1), { width: 1280, height: 1 });
});

test("SVG and files exceeding the input byte limit are rejected before decoding", async () => {
	await assert.rejects(
		compressCommentImage(
			new File(["<svg/>"], "image.svg", { type: "image/svg+xml" }),
		),
		/请选择/u,
	);
	await assert.rejects(
		compressCommentImage(
			new File([new Uint8Array(12 * 1024 * 1024 + 1)], "image.png", {
				type: "image/png",
			}),
		),
		/12 MB/u,
	);
});

test("animated GIFs cannot bypass the pixel and byte limits", async () => {
	const header = new Uint8Array([71, 73, 70, 56, 57, 97, 128, 7, 56, 4]);
	await assert.rejects(
		compressCommentImage(
			new File([header], "large.gif", { type: "image/gif" }),
		),
		/1280×960/u,
	);
	header.set([64, 1, 180, 0], 6);
	await assert.rejects(
		compressCommentImage(
			new File([header, new Uint8Array(1024 * 1024)], "heavy.gif", {
				type: "image/gif",
			}),
		),
		/1 MB/u,
	);
	await assert.rejects(
		compressCommentImage(
			new File(["invalid"], "broken.gif", { type: "image/gif" }),
		),
		/无法读取/u,
	);
});
