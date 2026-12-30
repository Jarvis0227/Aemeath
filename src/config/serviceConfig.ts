/** Optional service endpoints. Leave empty for a standalone static site. */
export const serviceConfig = {
	serverStatusUrl: "",
	friendVisibilityUrl: "",
	commentLabelsUrl: "",
	commentAdminUrl: "",
	visitorLocationUrl: "",
	ownerWalineUserIds: [] as number[],
	aiWalineUserIds: [] as number[],
	// 仅在服务端支持 type=like-status 和可撤销点赞时开启。
	walineLikeStatus: false,
	// 指定友链页的站长留言 ID 后，在该留言下展示静态示例。留空时不展示。
	friendReviewExampleCommentId: "",
};
