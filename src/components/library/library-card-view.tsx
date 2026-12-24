import {
	Check,
	Ellipsis,
	FileText,
	FolderOpen,
	MessageSquarePlus,
	Pencil,
	RotateCw,
	SlidersHorizontal,
	Trash2,
} from "lucide-react";
import {
	type FocusEvent,
	type MouseEvent,
	memo,
	type ReactNode,
	useCallback,
	useEffect,
	useId,
	useMemo,
	useRef,
	useState,
} from "react";
import { useTranslation } from "react-i18next";
import { useStore } from "zustand";
import { CardBackInspector } from "@/components/library/card-back-inspector";
import type { LibraryCardDrag } from "@/components/library/hooks/use-library-card-drag";
import type { LibraryFolder } from "@/components/library/library-folders";
import { LibraryPaperMenuItems } from "@/components/library/library-row-menu";
import {
	addedDate,
	type PaperRow,
} from "@/components/library/library-row-utils";
import {
	folderSelectionKey,
	paperSelectionKey,
} from "@/components/library/library-selection";
import { PaperTitle } from "@/components/paper/paper-title";
import { Button } from "@/components/ui/button";
import {
	DropdownMenu,
	DropdownMenuContent,
	DropdownMenuItem,
	DropdownMenuSeparator,
	DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
	Popover,
	PopoverContent,
	PopoverTrigger,
} from "@/components/ui/popover";
import { useCustomProperties } from "@/hooks/use-app-stores";
import { useInView } from "@/hooks/use-in-view";
import { vaultPathKey } from "@/lib/core/path";
import { cn } from "@/lib/core/utils";
import type { PaperMetadata } from "@/lib/paper";
import {
	type CustomProperty,
	customPropertiesStore,
	propertyType,
} from "@/lib/paper/custom-properties-store";
import { loadLibraryThumbnail } from "@/lib/pdf/library-thumbnail";
import { notifyError } from "@/lib/platform/notify";
import { readJsonStorage, writeJsonStorage } from "@/lib/platform/storage";
import { STORAGE_KEYS } from "@/lib/platform/storage-registry";
import { joinVaultPath } from "@/lib/vault/path";
import { isRemoteVaultHandle } from "@/lib/vault/remote/remote-vault";
import { revealInFileManager, revealInOsLabelKey } from "@/lib/vault/reveal";
import { presentAgentComposer } from "@/lib/workspace/agent/composer-focus";
import { broadcastAgentAttachContext } from "@/lib/workspace/agent/context-attach";

const gridClass =
	"grid grid-cols-[repeat(auto-fill,minmax(min(100%,13rem),1fr))] gap-x-4 gap-y-5";
const cardSurfaceClass = "group relative isolate min-w-0";
const cardIconClass =
	"cursor-pointer rounded-full border border-border/60 bg-popover/90 text-popover-foreground shadow-raised backdrop-blur-md hover:bg-popover focus-visible:border-ring motion-reduce:transition-none";
const cardControlClass = cn(
	cardIconClass,
	"absolute top-2 z-10 [@media(hover:hover)]:pointer-events-none [@media(hover:hover)]:opacity-0 group-hover:pointer-events-auto group-hover:opacity-100 group-has-[:focus-visible]:pointer-events-auto group-has-[:focus-visible]:opacity-100 data-[state=open]:pointer-events-auto data-[state=open]:opacity-100 aria-checked:pointer-events-auto aria-checked:opacity-100",
);
const flipButtonBaseClass = cn(
	cardIconClass,
	"absolute right-2 bottom-2 z-10 flex size-7 items-center justify-center transition-all duration-200 hover:scale-105 active:scale-95 after:absolute after:-inset-2 after:rounded-full after:content-['']",
);
const selectedControlClass =
	"border-primary bg-primary text-primary-foreground hover:bg-primary/90 hover:text-primary-foreground";
const folderPocketClass =
	"absolute inset-x-0 bottom-0 h-(--folder-pocket-height) rounded-xl";
const folderControlVisibilityClass =
	"[@media(hover:hover)]:opacity-0 group-hover:opacity-100 group-has-[:focus-visible]:opacity-100 data-[state=open]:opacity-100";
const cardTitleClass = "mt-2 text-sm font-medium leading-5";
const cardCaptionClass = "mt-0.5 block text-muted-foreground text-xs";
const sectionHeadingClass = "mb-2 text-muted-foreground text-xs font-medium";
const folderStackLayouts = [
	[],
	["top-[16%] left-[13%]"],
	[
		"top-[13%] left-[15%] rotate-5 [--folder-paper-x:0.3125rem]",
		"top-[17%] left-[12%] [--folder-paper-x:-0.1875rem]",
	],
	[
		"top-[13%] left-[9%] -rotate-5 [--folder-paper-x:-0.375rem]",
		"top-[14%] left-[16%] rotate-5 [--folder-paper-x:0.375rem]",
		"top-[18%] left-[12%]",
	],
];

function readStoredIds(key: string): string[] {
	const raw = readJsonStorage<unknown>(key, []);
	if (!Array.isArray(raw)) return [];
	return raw.filter((item): item is string => typeof item === "string");
}

/**
 * Per-vault multi-column selection for card backs.
 * Defaults to closed (`[]`) so cards keep their original look until enabled.
 */
export function useCardBackFields(vaultPath: string | null) {
	const properties = useCustomProperties();
	const loading = useStore(customPropertiesStore, (s) => s.loading);
	const loadedVault = useStore(customPropertiesStore, (s) => s.loadedVault);
	const storageKey =
		STORAGE_KEYS.libraryCardBackFieldsPrefix + vaultPathKey(vaultPath ?? "");

	const [storedIds, setStoredIds] = useState<string[]>(() =>
		readStoredIds(storageKey),
	);

	// Read the new vault's selection before pruning so a switch cannot overwrite it.
	useEffect(() => {
		const ids = readStoredIds(storageKey);
		if (loading || !vaultPath || loadedVault !== vaultPath) {
			setStoredIds(ids);
			return;
		}
		const valid = new Set(properties.map((p) => p.id));
		const next = ids.filter((id) => valid.has(id));
		setStoredIds(next);
		if (next.length !== ids.length) writeJsonStorage(storageKey, next);
	}, [loading, loadedVault, vaultPath, properties, storageKey]);

	const selectedIdSet = useMemo(() => new Set(storedIds), [storedIds]);
	const selectedProperties = useMemo(
		() => properties.filter((p) => selectedIdSet.has(p.id)),
		[properties, selectedIdSet],
	);

	const updateIds = useCallback(
		(next: string[]) => {
			setStoredIds(next);
			writeJsonStorage(storageKey, next);
		},
		[storageKey],
	);

	const toggle = useCallback(
		(id: string) => {
			updateIds(
				selectedIdSet.has(id)
					? storedIds.filter((item) => item !== id)
					: [...storedIds, id],
			);
		},
		[selectedIdSet, storedIds, updateIds],
	);

	const selectAll = useCallback(() => {
		updateIds(properties.map((p) => p.id));
	}, [properties, updateIds]);

	const clear = useCallback(() => {
		updateIds([]);
	}, [updateIds]);

	return useMemo(
		() => ({
			properties,
			selectedProperties,
			selectedIdSet,
			hasAvailable: properties.length > 0,
			enabled: selectedProperties.length > 0,
			toggle,
			selectAll,
			clear,
		}),
		[properties, selectedProperties, selectedIdSet, toggle, selectAll, clear],
	);
}

export type CardBackFields = ReturnType<typeof useCardBackFields>;

/** Toolbar multi-column popover configurator for card backs. */
export function CardFieldsConfigurator({ fields }: { fields: CardBackFields }) {
	const { t } = useTranslation("sidebar");
	const total = fields.properties.length;
	const selected = fields.selectedProperties.length;
	const allSelected = total > 0 && selected === total;

	if (total === 0) return null;

	return (
		<Popover>
			<PopoverTrigger asChild>
				<Button
					type="button"
					variant="ghost"
					size="xs"
					data-card-fields-trigger
					aria-label={t("papersLibrary.cardFields")}
					className={cn(
						"gap-1.5",
						selected > 0
							? "bg-accent/70 text-foreground hover:bg-accent"
							: "text-muted-foreground",
					)}
				>
					<SlidersHorizontal className="size-3.5" aria-hidden />
					<span>
						{selected > 0
							? t("papersLibrary.cardFieldsCount", { selected, total })
							: t("papersLibrary.cardFields")}
					</span>
				</Button>
			</PopoverTrigger>
			<PopoverContent align="end" className="w-56 p-2">
				<div className="mb-1.5 flex items-center justify-between gap-2 px-1.5 pt-0.5">
					<span className="font-medium text-[11px] text-muted-foreground">
						{t("papersLibrary.cardFieldsHeading")}
					</span>
					<div className="flex items-center gap-2 text-[11px]">
						<button
							type="button"
							disabled={allSelected}
							onClick={fields.selectAll}
							className="text-primary hover:underline disabled:cursor-default disabled:opacity-40 disabled:no-underline"
						>
							{t("papersLibrary.cardFieldsSelectAll")}
						</button>
						<button
							type="button"
							disabled={selected === 0}
							onClick={fields.clear}
							className="text-muted-foreground hover:text-foreground disabled:cursor-default disabled:opacity-40"
						>
							{t("papersLibrary.cardFieldsClear")}
						</button>
					</div>
				</div>
				<div className="agentero-scroll max-h-60 space-y-0.5 overflow-y-auto">
					{fields.properties.map((prop) => {
						const checked = fields.selectedIdSet.has(prop.id);
						return (
							<button
								key={prop.id}
								type="button"
								data-card-field-option
								aria-pressed={checked}
								onClick={() => fields.toggle(prop.id)}
								className="flex w-full cursor-pointer items-center justify-between gap-2 rounded-md px-2 py-1.5 text-left text-xs transition-colors hover:bg-accent"
							>
								<span className="min-w-0 truncate">{prop.name}</span>
								<span
									className={cn(
										"flex size-4 shrink-0 items-center justify-center rounded-full border transition-colors",
										checked
											? "border-primary bg-primary text-primary-foreground"
											: "border-muted-foreground/40",
									)}
								>
									{checked ? <Check className="size-2.5 stroke-[3]" /> : null}
								</span>
							</button>
						);
					})}
				</div>
			</PopoverContent>
		</Popover>
	);
}

function PdfThumbnail({
	path,
	className,
	fallback = null,
}: {
	path: string;
	className: string;
	fallback?: ReactNode;
}) {
	const [url, setUrl] = useState<string | null>(null);
	useEffect(() => {
		setUrl(null);
		const controller = new AbortController();
		let objectUrl: string | null = null;
		void loadLibraryThumbnail(path, controller.signal).then((cover) => {
			if (!cover || controller.signal.aborted) return;
			objectUrl = URL.createObjectURL(cover);
			setUrl(objectUrl);
		});
		return () => {
			controller.abort();
			if (objectUrl) URL.revokeObjectURL(objectUrl);
		};
	}, [path]);

	return url ? (
		<img
			src={url}
			alt=""
			draggable={false}
			className={cn(
				"pointer-events-none absolute bg-white object-cover object-top",
				className,
			)}
		/>
	) : (
		fallback
	);
}

function FolderArtwork({
	previews,
	vaultPath,
	dropEnabled,
}: {
	previews: LibraryFolder["previews"];
	vaultPath: string | null;
	dropEnabled: boolean;
}) {
	const ref = useRef<HTMLSpanElement>(null);
	const inView = useInView(ref, { rootMargin: "160px 0px", keepAlive: false });
	return (
		<div
			aria-hidden
			className="pointer-events-none absolute inset-0 text-(--folder-fill) peer-hover/open:text-[color-mix(in_oklab,var(--folder-fill),var(--foreground)_6%)] peer-focus-visible/open:text-[color-mix(in_oklab,var(--folder-fill),var(--foreground)_12%)] motion-safe:transition-colors motion-safe:duration-(--motion-duration-fast)"
		>
			<span className="absolute inset-x-0 top-3 bottom-0 rounded-xl bg-current" />
			<span className="absolute top-0 left-0 h-6 w-[37%] rounded-tl-xl bg-current after:absolute after:inset-y-0 after:right-0 after:w-6 after:origin-top after:skew-x-[40deg] after:rounded-tr-md after:bg-current" />
			<span
				ref={ref}
				className="absolute inset-x-0 inset-y-1 overflow-hidden rounded-xl"
			>
				{vaultPath
					? previews.map(({ path, revision }, index) => (
							<span
								key={`${path}:${revision}`}
								className={cn(
									"absolute aspect-[3/4] w-3/4 overflow-hidden rounded-lg bg-card shadow-raised ring-1 ring-border/60 last:[--folder-paper-y:-0.4375rem] motion-safe:transform-[translate(0px,0px)] motion-safe:transition-[transform] motion-safe:duration-320 motion-safe:ease-[cubic-bezier(0.42,0,0.58,1)] motion-safe:group-hover:transform-[translate(var(--folder-paper-x,0px),var(--folder-paper-y,-0.25rem))] motion-safe:group-data-[drop-active]:transform-[translate(var(--folder-paper-x,0px),var(--folder-paper-y,-0.25rem))]",
									folderStackLayouts[previews.length]?.[index],
								)}
							>
								{inView ? (
									<PdfThumbnail
										path={joinVaultPath(vaultPath, path)}
										className="inset-0 size-full"
									/>
								) : null}
							</span>
						))
					: null}
			</span>
			{dropEnabled ? (
				<div
					data-library-folder-preview-slot
					className="absolute inset-0 overflow-clip rounded-xl"
				/>
			) : null}
			<span
				className={cn(
					folderPocketClass,
					"bg-linear-to-b from-(--folder-pocket-fill)/55 to-(--folder-pocket-fill)/95 to-70% shadow-raised ring-1 ring-border/70 ring-inset [--folder-pocket-fill:color-mix(in_oklab,var(--folder-fill),white_40%)] dark:[--folder-pocket-fill:color-mix(in_oklab,var(--folder-fill),var(--foreground)_6%)]",
				)}
			/>
		</div>
	);
}

type SelectCard = (key: string, mods: { shift: boolean }) => void;

function CardSelectionMark({ selected }: { selected: boolean }) {
	return selected ? (
		<Check className="size-4" aria-hidden />
	) : (
		<span
			className="size-3.5 rounded-full border border-muted-foreground/65"
			aria-hidden
		/>
	);
}

function CardActions({
	title,
	folder = false,
	open,
	onOpenChange,
	children,
}: {
	title: string;
	folder?: boolean;
	open?: boolean;
	onOpenChange?: (open: boolean) => void;
	children: ReactNode;
}) {
	const { t } = useTranslation("sidebar");
	return (
		<DropdownMenu open={open} onOpenChange={onOpenChange}>
			<DropdownMenuTrigger asChild>
				<Button
					type="button"
					variant="ghost"
					size="icon-sm"
					onClick={(e) => e.stopPropagation()}
					className={
						folder
							? cn(
									cardIconClass,
									folderControlVisibilityClass,
									"absolute right-3 bottom-3 z-20 [@media(hover:hover)]:pointer-events-none group-hover:pointer-events-auto group-has-[:focus-visible]:pointer-events-auto data-[state=open]:pointer-events-auto",
								)
							: cn(cardControlClass, "right-2")
					}
					aria-label={t("papersLibrary.cardActions", { title })}
				>
					<Ellipsis aria-hidden />
				</Button>
			</DropdownMenuTrigger>
			<DropdownMenuContent
				side="bottom"
				align={folder ? "end" : "start"}
				className="w-52"
				onClick={(e) => e.stopPropagation()}
			>
				{children}
			</DropdownMenuContent>
		</DropdownMenu>
	);
}

function CardControls({
	title,
	selected,
	menuOpen,
	onMenuOpenChange,
	onToggle,
	children,
}: {
	title: string;
	selected: boolean;
	menuOpen: boolean;
	onMenuOpenChange: (open: boolean) => void;
	onToggle: (event: MouseEvent<HTMLButtonElement>) => void;
	children: ReactNode;
}) {
	const { t } = useTranslation("sidebar");
	return (
		<>
			<Button
				type="button"
				role="checkbox"
				variant="ghost"
				size="icon-sm"
				className={cn(
					cardControlClass,
					"left-2",
					selected && selectedControlClass,
				)}
				aria-label={t(
					selected
						? "papersLibrary.selection.deselectItem"
						: "papersLibrary.selection.selectRow",
					{ title },
				)}
				aria-checked={selected}
				onClick={(e) => {
					e.stopPropagation();
					onToggle(e);
				}}
			>
				<CardSelectionMark selected={selected} />
			</Button>
			<CardActions
				title={title}
				open={menuOpen}
				onOpenChange={onMenuOpenChange}
			>
				{children}
			</CardActions>
		</>
	);
}

const PaperCard = memo(function PaperCard({
	row,
	index,
	vaultPath,
	selected,
	dateFormat,
	selectedProperties,
	showBacks,
	flipSeq,
	drag,
	onSelect,
	onPaperClick,
}: {
	row: PaperRow;
	index: number;
	vaultPath: string | null;
	selected: boolean;
	dateFormat: Intl.DateTimeFormat;
	selectedProperties: CustomProperty[];
	showBacks: boolean;
	flipSeq: number;
	drag?: LibraryCardDrag;
	onSelect: SelectCard;
	onPaperClick: (event: MouseEvent<HTMLElement>, paper: PaperMetadata) => void;
}) {
	const { t } = useTranslation(["sidebar", "common"]);
	const paper = row.paper;
	const title = paper.title?.trim() || paper.id;
	const date = addedDate(paper.added_at);
	const path =
		vaultPath && paper.path && paper.has_pdf !== false
			? joinVaultPath(vaultPath, paper.path)
			: null;
	const canEdit = Boolean(
		vaultPath && paper.path && !isRemoteVaultHandle(vaultPath),
	);
	const flipEnabled = selectedProperties.length > 0;

	const ref = useRef<HTMLLIElement>(null);
	const card3dRef = useRef<HTMLDivElement>(null);
	const flipLockTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
	const inView = useInView(ref, { rootMargin: "160px 0px", keepAlive: false });

	const groupKey = `${showBacks}:${flipSeq}`;
	const [override, setOverride] = useState<{
		key: string;
		value: boolean;
	} | null>(null);
	const [menuOpen, setMenuOpen] = useState(false);
	const [editingBack, setEditingBack] = useState(false);
	const [editingPropId, setEditingPropId] = useState<string | null>(null);
	const [selectOpen, setSelectOpen] = useState(false);
	const [focused, setFocused] = useState(false);

	const activeEditingPropId =
		editingPropId && selectedProperties.some((p) => p.id === editingPropId)
			? editingPropId
			: null;

	useEffect(() => {
		return () => {
			if (flipLockTimerRef.current) clearTimeout(flipLockTimerRef.current);
		};
	}, []);

	const editing = editingBack || activeEditingPropId !== null || selectOpen;
	// Keep focused controls, open menus, and active editors mounted offscreen.
	const mounted = inView || editing || focused || menuOpen;
	const manualFlip = override?.key === groupKey ? override.value : undefined;
	const flipped = flipEnabled && mounted && (manualFlip ?? showBacks);

	// A group flip must close editors just like an individual flip.
	useEffect(() => {
		if (!flipEnabled) setOverride(null);
		if (flipped) setMenuOpen(false);
		else {
			setEditingBack(false);
			setEditingPropId(null);
			setSelectOpen(false);
		}
	}, [flipped, flipEnabled]);

	const handleFlipClick = (e: MouseEvent<HTMLButtonElement>) => {
		e.stopPropagation();
		setMenuOpen(false);
		// Lock hover micro-tilt via DOM attribute for zero extra React renders.
		const el = card3dRef.current;
		if (el) {
			el.dataset.flipping = "";
			if (flipLockTimerRef.current) clearTimeout(flipLockTimerRef.current);
			flipLockTimerRef.current = setTimeout(() => {
				delete el.dataset.flipping;
			}, 540);
		}
		setOverride({ key: groupKey, value: !flipped });
	};

	const handleStartEditBack = () => {
		if (!canEdit) return;
		setEditingBack(true);
		// If only one text property is selected, jump straight into its editor.
		if (
			selectedProperties.length === 1 &&
			propertyType(selectedProperties[0]) === "text"
		) {
			setEditingPropId(selectedProperties[0].id);
		}
	};

	const handleToggleEditBack = (e: MouseEvent<HTMLButtonElement>) => {
		e.stopPropagation();
		if (editingBack || activeEditingPropId !== null) {
			setEditingBack(false);
			setEditingPropId(null);
		} else {
			handleStartEditBack();
		}
	};

	const handleBlur = (e: FocusEvent<HTMLLIElement>) => {
		if (!e.currentTarget.contains(e.relatedTarget as Node | null)) {
			setFocused(false);
		}
	};

	const cardDrag = flipped ? undefined : drag;
	const fallback = <FileText className="size-8 text-muted-foreground/65" />;

	return (
		<li
			ref={ref}
			onFocus={() => setFocused(true)}
			onBlur={handleBlur}
			className={cn(
				cardSurfaceClass,
				"before:pointer-events-none before:absolute before:-inset-1.5 before:-z-1 before:rounded-2xl data-selected:before:bg-primary/15 motion-safe:before:transition-colors motion-safe:before:duration-(--motion-duration-fast)",
				cardDrag && "cursor-grab active:cursor-grabbing",
			)}
			data-library-card
			data-selected={selected || undefined}
			data-library-paper
			data-flipped={flipped || undefined}
			data-library-paper-title={title}
			data-index={index}
			draggable={cardDrag ? true : undefined}
			onDragStart={
				cardDrag ? (event) => cardDrag.onPaperDragStart(row, event) : undefined
			}
			onDragEnd={cardDrag?.onPaperDragEnd}
		>
			{mounted ? (
				<div className="relative aspect-[4/3] w-full [perspective:1200px]">
					<div
						ref={card3dRef}
						data-menu-open={menuOpen ? "" : undefined}
						className={cn(
							"relative size-full rounded-xl [transform-style:preserve-3d] motion-safe:transition-transform motion-safe:duration-[520ms] motion-safe:ease-[cubic-bezier(0.32,0.72,0,1)] motion-reduce:transition-none",
							flipEnabled &&
								"motion-safe:[&:not([data-flipping]):not([data-menu-open]):has([data-flip-trigger]:hover)]:duration-300",
							flipped
								? "[transform:rotateY(180deg)] motion-safe:[&:not([data-flipping]):has([data-flip-trigger]:hover)]:[transform:rotateY(170deg)]"
								: flipEnabled &&
										"motion-safe:[&:not([data-flipping]):not([data-menu-open]):has([data-flip-trigger]:hover)]:[transform:rotateY(10deg)]",
						)}
					>
						{/* Front face: paper cover preview + corner controls */}
						<div
							data-card-front
							inert={flipped || undefined}
							aria-hidden={flipped}
							onClick={(event) => {
								if (menuOpen) {
									setMenuOpen(false);
									return;
								}
								onPaperClick(event, paper);
							}}
							className={cn(
								"absolute inset-0 cursor-pointer select-none rounded-xl bg-muted/40 [backface-visibility:hidden] [-webkit-backface-visibility:hidden] [transform:translateZ(1px)] transition-shadow duration-200 group-hover:shadow-raised",
								flipped && "pointer-events-none",
							)}
						>
							<div className="absolute inset-0 flex items-center justify-center overflow-hidden rounded-xl">
								{path ? (
									<PdfThumbnail
										key={paper.updated_at}
										path={path}
										className="inset-0 size-full"
										fallback={fallback}
									/>
								) : (
									fallback
								)}
								<span className="pointer-events-none absolute inset-0 rounded-[inherit] ring-1 ring-border/70 ring-inset" />
							</div>
							<CardControls
								title={title}
								selected={selected}
								menuOpen={menuOpen}
								onMenuOpenChange={setMenuOpen}
								onToggle={(event) =>
									onSelect(paperSelectionKey(paper), {
										shift: event.shiftKey,
									})
								}
							>
								<LibraryPaperMenuItems row={row} mode="dropdown" />
							</CardControls>
							{flipEnabled ? (
								<button
									type="button"
									data-flip-trigger
									data-card-flip
									onClick={handleFlipClick}
									title={t("papersLibrary.cardShowBack")}
									aria-label={t("papersLibrary.cardShowBack")}
									aria-pressed={false}
									className={cn(
										flipButtonBaseClass,
										"opacity-0 group-hover:opacity-100 focus-visible:opacity-100 [@media(hover:none)]:opacity-100",
									)}
								>
									<RotateCw className="size-3.5" aria-hidden />
								</button>
							) : null}
						</div>

						{/* Back face: Apple inspector custom properties + bottom-right controls */}
						{flipEnabled ? (
							<div
								data-card-back
								inert={!flipped || undefined}
								aria-hidden={!flipped}
								onClick={(e) => e.stopPropagation()}
								className={cn(
									"absolute inset-0 flex flex-col overflow-hidden rounded-xl border border-border/70 bg-card text-card-foreground shadow-xs [backface-visibility:hidden] [-webkit-backface-visibility:hidden] [transform:rotateY(180deg)_translateZ(1px)]",
									!flipped && "pointer-events-none",
								)}
							>
								<CardBackInspector
									paper={paper}
									selectedProperties={selectedProperties}
									flipped={flipped}
									canEdit={canEdit}
									editingBack={editingBack}
									editingPropId={activeEditingPropId}
									onStartEditBack={handleStartEditBack}
									onEditProp={setEditingPropId}
									onSelectPopoverOpenChange={setSelectOpen}
								/>
								{canEdit ? (
									<button
										type="button"
										data-card-edit
										onClick={handleToggleEditBack}
										title={t(
											editingBack || activeEditingPropId !== null
												? "papersLibrary.cardBackDone"
												: "papersLibrary.cardBackEdit",
										)}
										aria-label={t(
											editingBack || activeEditingPropId !== null
												? "papersLibrary.cardBackDone"
												: "papersLibrary.cardBackEdit",
										)}
										aria-pressed={editingBack || activeEditingPropId !== null}
										className={cn(
											cardIconClass,
											"absolute right-11 bottom-2 z-10 flex size-7 items-center justify-center transition-all duration-200 hover:scale-105 active:scale-95",
											editingBack || activeEditingPropId !== null
												? "border-primary bg-primary text-primary-foreground opacity-100 hover:bg-primary/90"
												: "opacity-0 group-hover:opacity-100 focus-visible:opacity-100 [@media(hover:none)]:opacity-100",
										)}
									>
										{editingBack || activeEditingPropId !== null ? (
											<Check className="size-3.5" aria-hidden />
										) : (
											<Pencil className="size-3.5" aria-hidden />
										)}
									</button>
								) : null}
								<button
									type="button"
									data-flip-trigger
									data-card-flip
									onClick={handleFlipClick}
									title={t("papersLibrary.cardShowFront")}
									aria-label={t("papersLibrary.cardShowFront")}
									aria-pressed={true}
									className={cn(
										flipButtonBaseClass,
										"opacity-65 hover:opacity-100 focus-visible:opacity-100",
									)}
								>
									<RotateCw className="size-3.5 -scale-x-100" aria-hidden />
								</button>
							</div>
						) : null}
					</div>
				</div>
			) : (
				<div
					aria-hidden
					className="aspect-[4/3] w-full rounded-xl bg-muted/40"
				/>
			)}
			<button
				type="button"
				data-hint
				data-hint-priority="1"
				className="block w-full min-w-0 cursor-pointer select-none rounded-xl text-left outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background"
				onClick={(event) => onPaperClick(event, paper)}
			>
				<PaperTitle
					text={title}
					className={cn(cardTitleClass, "line-clamp-2")}
				/>
				{date ? (
					<time dateTime={date.toISOString()} className={cardCaptionClass}>
						{t("papersLibrary.addedOn", { date: dateFormat.format(date) })}
					</time>
				) : null}
			</button>
		</li>
	);
});

export function LibraryCardView({
	folders,
	rows,
	vaultPath,
	visible,
	selectedKeys,
	selectedProperties = [],
	showBacks = false,
	flipSeq = 0,
	drag,
	onSelect,
	onNavigateFolder,
	onRenameFolder,
	onDeleteFolder,
	onPaperClick,
}: {
	folders: LibraryFolder[];
	rows: PaperRow[];
	vaultPath: string | null;
	visible: boolean;
	selectedKeys: ReadonlySet<string>;
	selectedProperties?: CustomProperty[];
	showBacks?: boolean;
	flipSeq?: number;
	drag?: LibraryCardDrag;
	onSelect: SelectCard;
	onNavigateFolder?: (path: string) => void;
	onRenameFolder?: (absPath: string, name: string) => void;
	onDeleteFolder?: (absPath: string) => void;
	onPaperClick: (event: MouseEvent<HTMLElement>, paper: PaperMetadata) => void;
}) {
	const { t, i18n } = useTranslation("sidebar");
	const folderLabelId = useId();
	const dateFormat = useMemo(
		() => new Intl.DateTimeFormat(i18n.language, { dateStyle: "medium" }),
		[i18n.language],
	);
	const localVaultPath =
		visible && vaultPath && !isRemoteVaultHandle(vaultPath) ? vaultPath : null;
	return (
		<div className="space-y-6 px-6 py-4 sm:px-7">
			{folders.length > 0 ? (
				<section aria-label={t("papersLibrary.folders")}>
					<h2 className={sectionHeadingClass}>{t("papersLibrary.folders")}</h2>
					<ul className={gridClass}>
						{folders.map(({ name, path, paperCount, previews }, index) => {
							const key = folderSelectionKey(path);
							const selected = selectedKeys.has(key);
							const absPath = vaultPath ? joinVaultPath(vaultPath, path) : null;
							const nameId = `${folderLabelId}-name-${index}`;
							const countId = `${folderLabelId}-count-${index}`;
							return (
								<li
									key={key}
									className={cn(
										cardSurfaceClass,
										"aspect-square min-h-36 self-start rounded-xl md:aspect-[10/11] [--folder-fill:var(--muted)] [--folder-pocket-height:3.875rem] data-selected:[--folder-fill:color-mix(in_oklab,var(--muted),var(--primary)_16%)] data-[drop-active]:[--folder-fill:color-mix(in_oklab,var(--muted),var(--primary)_28%)]",
									)}
									data-library-card
									data-selected={selected || undefined}
									{...drag?.dropTargetProps(path)}
								>
									<button
										type="button"
										title={name}
										aria-labelledby={nameId}
										aria-describedby={countId}
										className="peer/open absolute inset-x-0 top-0 bottom-(--folder-pocket-height) z-10 w-full cursor-pointer appearance-none bg-transparent outline-none"
										onClick={() => onNavigateFolder?.(path)}
									/>
									<FolderArtwork
										previews={previews}
										vaultPath={localVaultPath}
										dropEnabled={Boolean(drag)}
									/>
									<input
										type="checkbox"
										checked={selected}
										aria-label={t(
											selected
												? "papersLibrary.selection.deselectItem"
												: "papersLibrary.selection.selectRow",
											{ title: name },
										)}
										aria-describedby={countId}
										className={cn(
											folderPocketClass,
											"peer z-10 w-full cursor-pointer opacity-0",
										)}
										onChange={(event) =>
											onSelect(key, {
												shift:
													event.nativeEvent instanceof globalThis.MouseEvent &&
													event.nativeEvent.shiftKey,
											})
										}
									/>
									<span
										className={cn(
											folderPocketClass,
											"pointer-events-none flex select-none items-end justify-between gap-2 py-3 pr-[2.9375rem] pl-3 text-left peer-hover:bg-foreground/4 peer-focus-visible:ring-2 peer-focus-visible:ring-ring peer-focus-visible:ring-inset",
										)}
									>
										<span className="min-w-0">
											<span
												id={nameId}
												className="block truncate text-sm font-medium leading-5"
											>
												{name}
											</span>
											<span id={countId} className={cardCaptionClass}>
												{t("papersLibrary.folderPaperCount", {
													count: paperCount,
												})}
											</span>
										</span>
										<span
											className={cn(
												"flex size-7 shrink-0 items-center justify-center rounded-full border border-border/60 bg-popover text-popover-foreground shadow-raised",
												folderControlVisibilityClass,
												"motion-safe:transition-opacity motion-safe:duration-(--motion-duration-fast)",
												selected && selectedControlClass,
											)}
										>
											<CardSelectionMark selected={selected} />
										</span>
									</span>
									<CardActions title={name} folder>
										<DropdownMenuItem onSelect={() => onNavigateFolder?.(path)}>
											<FolderOpen className="size-3.5" />
											{t("papersLibrary.rowOpen")}
										</DropdownMenuItem>
										{absPath ? (
											<>
												<DropdownMenuSeparator />
												<DropdownMenuItem
													onSelect={() => {
														broadcastAgentAttachContext([absPath]);
														presentAgentComposer();
													}}
												>
													<MessageSquarePlus className="size-3.5" />
													{t("fileTree.addToChat")}
												</DropdownMenuItem>
												{vaultPath && !isRemoteVaultHandle(vaultPath) ? (
													<DropdownMenuItem
														onSelect={() =>
															void revealInFileManager(absPath).catch(() =>
																notifyError(t("fileTree.revealFailed")),
															)
														}
													>
														<FolderOpen className="size-3.5" />
														{t(revealInOsLabelKey())}
													</DropdownMenuItem>
												) : null}
												{onRenameFolder || onDeleteFolder ? (
													<DropdownMenuSeparator />
												) : null}
												{onRenameFolder ? (
													<DropdownMenuItem
														onSelect={() => onRenameFolder(absPath, name)}
													>
														<Pencil className="size-3.5" />
														{t("fileTree.rename")}
													</DropdownMenuItem>
												) : null}
												{onDeleteFolder ? (
													<DropdownMenuItem
														variant="destructive"
														onSelect={() => onDeleteFolder(absPath)}
													>
														<Trash2 className="size-3.5" />
														{t("fileTree.delete")}
													</DropdownMenuItem>
												) : null}
											</>
										) : null}
									</CardActions>
								</li>
							);
						})}
					</ul>
				</section>
			) : null}
			{rows.length > 0 ? (
				<section aria-label={t("papersLibrary.title")}>
					{folders.length > 0 ? (
						<h2 className={sectionHeadingClass}>{t("papersLibrary.title")}</h2>
					) : null}
					<ul className={gridClass}>
						{rows.map((row, index) => {
							const key = paperSelectionKey(row.paper);
							return (
								<PaperCard
									key={key}
									row={row}
									index={index}
									vaultPath={localVaultPath}
									selected={selectedKeys.has(key)}
									dateFormat={dateFormat}
									selectedProperties={selectedProperties}
									showBacks={showBacks}
									flipSeq={flipSeq}
									drag={drag}
									onSelect={onSelect}
									onPaperClick={onPaperClick}
								/>
							);
						})}
					</ul>
				</section>
			) : null}
		</div>
	);
}
