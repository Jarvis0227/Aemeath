import type { GalleryConfig } from "@/types/galleryConfig";

// Add album metadata here and images under public/gallery/<album-id>/.
export const galleryConfig: GalleryConfig = {
	albums: [
		{
			id: "postcards",
			name: "七张明信片",
			description: "十二月刊的七张插画，按六月至十二月的顺序排列。",
			date: "2026-12-24",
			tags: ["插画", "月刊"],
		},
	],
	columnWidth: 240,
};
