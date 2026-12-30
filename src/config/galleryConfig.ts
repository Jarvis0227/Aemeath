import type { GalleryConfig } from "@/types/galleryConfig";

// Add album metadata here and images under public/gallery/<album-id>/.
export const galleryConfig: GalleryConfig = {
	albums: [
		{
			id: "postcards",
			name: "七张明信片",
			description: "从六月到十二月，每个月挑一张插画，给那段日子留一个书签。",
			date: "2026-12-24",
			tags: ["插画", "月刊"],
		},
	],
	columnWidth: 240,
};
