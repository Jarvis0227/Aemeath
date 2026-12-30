import { resizeLetter } from "./waline-letters";

// Only recognise the public outcome_reply format. Leave normal conversations
// and incomplete notices to Waline, including their links and reply actions.
const outcomes = new Map([
	["基本符合互换原则", "初审通过"],
	["未通过：还需补充或核对", "初审需补充资料"],
	["未通过", "初审未通过"],
	["暂时无法完成核验", "初审暂未完成"],
]);

function reportLines(content: HTMLElement) {
	const copy = content.cloneNode(true) as HTMLElement;
	for (const br of copy.querySelectorAll("br")) br.replaceWith("\n");
	for (const block of copy.querySelectorAll("p,div,small")) block.append("\n");
	return (copy.textContent || "")
		.split("本信息由Ai自动理解后调用")[0]
		.split(/\n+/u)
		.map((line) => line.trim())
		.filter(Boolean);
}

function readableLine(line: string) {
	return (
		line
			// Old notices sometimes guessed the current year from the model's
			// training data. A relative date in an archived report isn't reliable.
			.replace(
				/(?:另|另外，)?文章日期[^。]*当前(?:应)?为\s*\d{4}\s*年[^。]*。?/gu,
				"",
			)
			.replace(/在回链确认及日期异常解释前/gu, "在确认回链前")
			.replace(/\bunknown\b/giu, "待确认")
			.replace(/暂挂needs_info/giu, "需要补充资料")
			.replace(/\bneeds_info\b/giu, "待补充资料")
			.replace(/\bnull\b/giu, "暂无法判断")
			.replace(/(?<!网)站长(?!期)/gu, "本站主理人")
			.replace(/二次元视觉线索加分[：:]\s*\+0。/gu, "")
	);
}

function parseReview(content: HTMLElement) {
	const lines = reportLines(content);
	const verdict = lines[0]
		?.split(/[｜|]/u)
		.pop()
		?.trim()
		.replace(/^AI\s*(?:审核[：:]?)?/u, "")
		.replace(/[。.]$/u, "");
	const title = verdict && outcomes.get(verdict);
	const analysis = lines.find((line) => /^分析[：:]/u.test(line));
	const link = lines.find((line) => /^回链核验[：:]/u.test(line));
	if (!title || !analysis || !link) return;

	const checks: [string, boolean][] = [];
	if (
		/(?:站点|网站|主页)(?:可正常|可以正常|可|正常)访问/u.test(analysis) &&
		!/(?:站点|网站|主页)(?:无法|不可|不能|未能)/u.test(analysis)
	)
		checks.push(["站点可访问", true]);
	if (
		/头像(?:可用|正常|可访问|可正常访问)/u.test(analysis) &&
		!/头像(?:不|无|失)/u.test(analysis)
	)
		checks.push(["头像正常", true]);
	if (
		/(?:支持|使用|启用|采用|[（(])\s*HTTPS\b/iu.test(analysis) &&
		!/(?:未|不)(?:支持|使用|启用|采用)\s*HTTPS/iu.test(analysis)
	)
		checks.push(["HTTPS", true]);
	const linked = link.includes("已在页面识别到");
	checks.push([linked ? "已找到回链" : "回链待确认", linked]);
	const deductions = lines.find((line) => line.startsWith("评分扣分项")) || "";
	const missing = ["RSS", "主页图"].filter((key) =>
		deductions.replaceAll(" ", "").includes(`缺少${key}`),
	);
	if (missing.length) checks.push([`缺少 ${missing.join(" 与 ")}`, false]);
	const score = lines
		.join("\n")
		.match(/规则匹配评分\s*(100|\d{1,2})\s*\/\s*100/u)?.[1];
	const details = lines
		.slice(1)
		.filter((line) => !line.startsWith("AI 仅提供初审"))
		.map(readableLine)
		.filter(Boolean);
	return { title, checks, score, details };
}

function part<K extends keyof HTMLElementTagNameMap>(
	tag: K,
	name: string,
	text?: string,
) {
	const element = document.createElement(tag);
	if (name) element.className = name;
	if (text) element.textContent = text;
	return element;
}

function makeReceipt(
	id: string,
	review: NonNullable<ReturnType<typeof parseReview>>,
) {
	const receipt = part("div", "letter-receipt");
	const title = part("strong", "receipt-title", review.title);
	const checks = part("div", "receipt-checks");
	for (const [label, ok] of review.checks)
		checks.append(part("span", ok ? "is-ok" : "is-pending", label));
	const row = part("div", "receipt-row");
	if (review.score !== undefined) {
		const score = part("span", "receipt-score", "规则匹配度");
		const meter = part("meter", "");
		meter.max = 100;
		meter.value = Number(review.score);
		meter.setAttribute("aria-label", "初审规则匹配度");
		score.append(meter, `${review.score} / 100`);
		row.append(score);
	}
	const button = part("button", "receipt-toggle");
	const action = document.createTextNode("查看");
	button.append(
		action,
		part("span", "receipt-long", "详细审核报告"),
		part("span", "receipt-short", "详情"),
	);
	button.type = "button";
	button.setAttribute("aria-expanded", "false");
	row.append(button);
	const report = part("div", "receipt-report");
	report.hidden = true;
	report.id = `letter-report-${id}`;
	button.setAttribute("aria-controls", report.id);
	for (const line of review.details) report.append(part("p", "", line));
	button.addEventListener("click", () => {
		resizeLetter(receipt, () => {
			report.hidden = !report.hidden;
			button.setAttribute("aria-expanded", String(!report.hidden));
			action.data = report.hidden ? "查看" : "收起";
		});
	});
	receipt.append(
		title,
		checks,
		row,
		report,
		part("div", "receipt-foot", "AI 仅供初审参考，最终由本站主理人确认。"),
	);
	return receipt;
}

// Waline may reuse a card after sorting or editing. Cache by actual source
// so a like or expanding the report does not rebuild it or lose focus.
const receipts = new WeakMap<
	HTMLElement,
	{ source: string; node?: HTMLElement }
>();

export function syncReviewReceipt(
	item: HTMLElement,
	content: HTMLElement | null,
): void {
	const previous = receipts.get(item);
	const source = content?.textContent || "";
	if (
		previous?.source === source &&
		(!previous.node ||
			previous.node.nextElementSibling === content?.parentElement)
	)
		return;
	previous?.node?.remove();
	receipts.delete(item);
	delete item.dataset.walineReceipt;
	if (!content || !source.includes("回链核验")) return;
	const review = parseReview(content);
	const node = review && makeReceipt(item.id, review);
	if (node) {
		content.parentElement?.before(node);
		item.dataset.walineReceipt = "true";
	}
	receipts.set(item, { source, node });
}

// A reply alone is not a decision. Match explicit statements from the
// site's owner templates and ignore quotations, questions and promises.
export function ownerDecision(
	reply: HTMLElement,
): "approved" | "declined" | "" {
	const text =
		reply
			.querySelector(":scope > .wl-card > .wl-content > div")
			?.textContent?.trim() || "";
	const statement = text
		.replace(/^亲爱的[^。！？\n]{1,60}?，(?=您好)/u, "")
		.replace(/^(?:您|你)好(?:呀|啊)?[！!,，\s]+/u, "");
	if (
		/^(?:您的|你的)?友链(?:申请)?(?:暂未通过|未通过|已拒绝|已移除)(?:审核)?(?:[，。！!,\s]|$)/u.test(
			statement,
		)
	)
		return "declined";
	if (
		/^(?:您的|你的)?友链(?:申请)?已(?:经)?(?:添加|通过|收录)(?:审核)?(?:了)?(?:[，。！!,～~\s]|$)/u.test(
			statement,
		)
	)
		return "approved";
	return "";
}
