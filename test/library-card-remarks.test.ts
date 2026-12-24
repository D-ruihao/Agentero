// @vitest-environment happy-dom

import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
	CardFieldsConfigurator,
	LibraryCardView,
	useCardBackFields,
} from "@/components/library/library-card-view";
import { buildPaperRow } from "@/components/library/library-row-utils";
import * as custom from "@/lib/paper/custom-properties-store";
import {
	type CustomProperty,
	customPropertiesStore,
} from "@/lib/paper/custom-properties-store";
import * as external from "@/lib/platform/open-external";

vi.mock("react-i18next", () => ({
	useTranslation: () => ({ t: (k: string) => k, i18n: { language: "en" } }),
}));
const inView = vi.hoisted(() => vi.fn(() => true));
vi.mock("@/hooks/use-in-view", () => ({ useInView: inView }));

const mk = (id: string, custom_props?: Record<string, string>) =>
	buildPaperRow({
		path: `papers/${id}`,
		id,
		type: "arxiv",
		title: id,
		authors: [],
		tags: [],
		status: "completed",
		is_read: false,
		added_at: "",
		updated_at: "",
		custom_props,
		has_pdf: false,
	});

const stage: CustomProperty = {
	id: "p_stage",
	name: "Stage",
	type: "select",
	orderIndex: 0,
	options: [
		{ id: "o1", name: "Core Read", color: "blue" },
		{ id: "o2", name: "Later", color: "green" },
	],
	createdAt: "t",
	updatedAt: "t",
};

const note: CustomProperty = {
	id: "p_note",
	name: "Note",
	type: "text",
	orderIndex: 1,
	options: [],
	createdAt: "t",
	updatedAt: "t",
};

const repo: CustomProperty = {
	id: "p_repo",
	name: "Repo",
	type: "text",
	orderIndex: 2,
	options: [],
	createdAt: "t",
	updatedAt: "t",
};

function find<T extends HTMLElement = HTMLElement>(
	scope: ParentNode,
	selector: string,
) {
	const result = scope.querySelector<T>(selector);
	if (!result) throw Error(`Missing ${selector}`);
	return result;
}

const click = async (scope: ParentNode, selector: string) =>
	act(async () => find(scope, selector).click());

const saveProperty = vi.spyOn(custom, "setPaperCustomProperty");
const openExternalUrl = vi.spyOn(external, "openExternalUrl");

function Harness({
	rows,
	vaultPath,
	showBacks = false,
	flipSeq = 0,
	drag,
	onPaperClick,
}: {
	rows: ReturnType<typeof mk>[];
	vaultPath: string | null;
	showBacks?: boolean;
	flipSeq?: number;
	drag: {
		didJustDrag: () => boolean;
		dropTarget: string | null;
		isDraggingPaper: boolean;
		onPaperDragStart: ReturnType<typeof vi.fn>;
		onPaperDragEnd: ReturnType<typeof vi.fn>;
		dropTargetProps: ReturnType<typeof vi.fn>;
	};
	onPaperClick: ReturnType<typeof vi.fn>;
}) {
	const fields = useCardBackFields(vaultPath);
	return createElement(
		"div",
		null,
		createElement(CardFieldsConfigurator, { fields }),
		createElement(LibraryCardView, {
			folders: [],
			rows,
			vaultPath,
			visible: true,
			selectedProperties: fields.selectedProperties,
			showBacks: fields.enabled && showBacks,
			flipSeq,
			selectedKeys: new Set(),
			drag,
			onSelect: vi.fn(),
			onPaperClick,
		}),
	);
}

describe("LibraryCardView multi-column 3D flip", () => {
	let el: HTMLDivElement;
	let root: Root;
	const onPaperClick = vi.fn();
	const drag = {
		didJustDrag: () => false,
		dropTarget: null,
		isDraggingPaper: false,
		onPaperDragStart: vi.fn(),
		onPaperDragEnd: vi.fn(),
		dropTargetProps: vi.fn(),
	};

	beforeEach(() => {
		inView.mockReturnValue(true);
		localStorage.clear();
		customPropertiesStore.setState({
			properties: [stage, note, repo],
			loading: false,
			loadedVault: "/test",
		});
		saveProperty.mockReset().mockResolvedValue(true);
		openExternalUrl.mockReset();
		onPaperClick.mockReset();
		drag.onPaperDragStart.mockReset();
		vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
		el = document.createElement("div");
		document.body.append(el);
		root = createRoot(el);
	});

	afterEach(async () => {
		await act(async () => root.unmount());
		el.remove();
		vi.unstubAllGlobals();
	});

	const renderHarness = async (opts?: {
		rows?: ReturnType<typeof mk>[];
		vaultPath?: string | null;
		showBacks?: boolean;
		flipSeq?: number;
	}) => {
		const rows = opts?.rows ?? [
			mk("filled", {
				p_stage: "o1",
				p_note: "First line\nSecond line",
				p_repo: "https://github.com/poco-ai/Agentero",
			}),
			mk("empty"),
		];
		await act(async () =>
			root.render(
				createElement(Harness, {
					rows,
					vaultPath: opts?.vaultPath === undefined ? "/test" : opts.vaultPath,
					showBacks: opts?.showBacks ?? false,
					flipSeq: opts?.flipSeq ?? 0,
					drag,
					onPaperClick,
				}),
			),
		);
		return [...el.querySelectorAll<HTMLLIElement>("li[data-library-paper]")];
	};

	const openConfigurator = async () => {
		await click(el, "[data-card-fields-trigger]");
	};

	const toggleField = async (name: string) => {
		const option = [
			...document.body.querySelectorAll<HTMLButtonElement>(
				"[data-card-field-option]",
			),
		].find((btn) => btn.textContent?.trim() === name);
		if (!option) throw Error(`Missing field checkbox ${name}`);
		await act(async () => option.click());
	};

	it("starts closed by default and hides the configurator when no custom properties exist", async () => {
		const cards = await renderHarness();
		// Configurator exists when properties exist, but flip buttons stay hidden until columns are selected.
		expect(el.querySelector("[data-card-fields-trigger]")).not.toBeNull();
		expect(cards[0].querySelector("[data-card-flip]")).toBeNull();
		expect(cards[0].querySelector("[data-card-back]")).toBeNull();

		await act(async () =>
			customPropertiesStore.setState({
				properties: [],
				loading: false,
				loadedVault: "/test",
			}),
		);
		expect(el.querySelector("[data-card-fields-trigger]")).toBeNull();
	});

	it("persists per-vault multi-column selection, splits compact/block layout, hides empty fields, and prunes deleted properties", async () => {
		await renderHarness();
		await openConfigurator();
		await toggleField("Stage");
		await toggleField("Note");
		await toggleField("Repo");

		const cards = [
			...el.querySelectorAll<HTMLLIElement>("li[data-library-paper]"),
		];
		const [filledCard, emptyCard] = cards;

		// Front flip button appears at bottom-right once fields are selected.
		const frontFlip = find(filledCard, "[data-card-front] [data-card-flip]");
		await act(async () => frontFlip.click());

		expect(filledCard.hasAttribute("data-flipped")).toBe(true);
		expect(filledCard.hasAttribute("draggable")).toBe(false);
		expect(onPaperClick).not.toHaveBeenCalled();

		// Compact select field lives in <dl>, block text fields below.
		const dl = find(filledCard, "[data-card-back] dl");
		expect(dl.textContent).toContain("Stage");
		expect(dl.textContent).toContain("Core Read");

		const back = find(filledCard, "[data-card-back]");
		expect(back.textContent).toContain("First line\nSecond line");

		// Standalone URL opens externally without opening the paper.
		const linkBtn = [...back.querySelectorAll("button")].find((b) =>
			b.textContent?.includes("github.com/poco-ai/Agentero"),
		);
		expect(linkBtn).toBeDefined();
		await act(async () => linkBtn?.click());
		expect(openExternalUrl).toHaveBeenCalledWith(
			"https://github.com/poco-ai/Agentero",
		);
		expect(onPaperClick).not.toHaveBeenCalled();

		// Empty card hides all empty fields and shows the empty state with edit entry.
		const emptyFlip = find(emptyCard, "[data-card-front] [data-card-flip]");
		await act(async () => emptyFlip.click());
		expect(find(emptyCard, "[data-card-back]").textContent).toContain(
			"papersLibrary.cardBackEmpty",
		);

		// Switching to another vault starts closed (isolated per vault).
		const otherCards = await renderHarness({ vaultPath: "/other" });
		expect(otherCards[0].querySelector("[data-card-flip]")).toBeNull();

		// Switching back restores persisted selection.
		const restoredCards = await renderHarness({ vaultPath: "/test" });
		expect(restoredCards[0].querySelector("[data-card-flip]")).not.toBeNull();

		// Deleting all selected properties automatically disables flip mode.
		await act(async () =>
			customPropertiesStore.setState({
				properties: [],
				loading: false,
				loadedVault: "/test",
			}),
		);
		expect(restoredCards[0].querySelector("[data-card-flip]")).toBeNull();
	});

	it("edits select options and multiline text in place, including empty fields, and preserves editors offscreen", async () => {
		await renderHarness();
		await openConfigurator();
		await toggleField("Stage");
		await toggleField("Note");

		const [filledCard, emptyCard] = [
			...el.querySelectorAll<HTMLLIElement>("li[data-library-paper]"),
		];
		await click(filledCard, "[data-card-front] [data-card-flip]");

		// Direct select option edit from compact row.
		await click(filledCard, '[data-card-back] button[aria-label="Stage"]');
		const laterOption = [
			...document.body.querySelectorAll<HTMLButtonElement>(
				'[role="dialog"] button',
			),
		].find((btn) => btn.textContent?.trim() === "Later");
		expect(laterOption).toBeDefined();
		await act(async () => laterOption?.click());
		expect(saveProperty).toHaveBeenCalledWith("papers/filled", "p_stage", "o2");
		expect(onPaperClick).not.toHaveBeenCalled();

		// Edit empty card via edit mode so empty fields become fillable.
		await click(emptyCard, "[data-card-front] [data-card-flip]");
		await click(emptyCard, "[data-card-edit]");
		const addBtn = [
			...find(emptyCard, "[data-card-back]").querySelectorAll("button"),
		].find((b) => b.textContent?.includes("papersLibrary.cardBackAddValue"));
		expect(addBtn).toBeDefined();
		await act(async () => addBtn?.click());

		const textarea = find<HTMLTextAreaElement>(emptyCard, "textarea");
		textarea.value = "line 1\nline 2";

		// Scrolling away keeps the active editor mounted.
		inView.mockReturnValue(false);
		await renderHarness();
		expect(textarea.isConnected).toBe(true);

		await act(async () =>
			textarea.dispatchEvent(
				new KeyboardEvent("keydown", {
					key: "Enter",
					ctrlKey: true,
					bubbles: true,
				}),
			),
		);
		expect(saveProperty).toHaveBeenCalledWith(
			"papers/empty",
			"p_note",
			"line 1\nline 2",
		);
	});

	it("applies flip-all group actions over manual flips and keeps back read-only without local vault", async () => {
		await renderHarness();
		await openConfigurator();
		await toggleField("Note");

		const [card] = [
			...el.querySelectorAll<HTMLLIElement>("li[data-library-paper]"),
		];
		await click(card, "[data-card-front] [data-card-flip]");
		expect(el.querySelectorAll("[data-flipped]")).toHaveLength(1);

		await renderHarness({ showBacks: true, flipSeq: 1 });
		expect(el.querySelectorAll("[data-flipped]")).toHaveLength(2);

		await click(card, "[data-card-back] [data-card-flip]");
		expect(el.querySelectorAll("[data-flipped]")).toHaveLength(1);

		const second = el.querySelectorAll<HTMLLIElement>(
			"li[data-library-paper]",
		)[1];
		await click(second, "[data-card-edit]");
		expect(second.querySelector("textarea")).not.toBeNull();
		await renderHarness({ showBacks: false, flipSeq: 2 });
		expect(second.querySelector("textarea")).toBeNull();
		expect(find(second, "[data-card-edit]").getAttribute("aria-pressed")).toBe(
			"false",
		);
		expect(el.querySelectorAll("[data-flipped]")).toHaveLength(0);

		// Focusing the editor closed the field picker. Reopen it for the read-only vault.
		const roCards = await renderHarness({ vaultPath: null });
		await openConfigurator();
		await toggleField("Note");
		await click(roCards[0], "[data-card-front] [data-card-flip]");
		expect(roCards[0].querySelector("[data-card-edit]")).toBeNull();
	});
});
