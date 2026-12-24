import { ExternalLink, Pencil } from "lucide-react";
import { useMemo } from "react";
import { useTranslation } from "react-i18next";
import { propertyLabel } from "@/components/library/library-row-utils";
import { SelectCell } from "@/components/library/select-cell";
import { TextCellEditor } from "@/components/library/text-cell";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/core/utils";
import type { PaperMetadata } from "@/lib/paper";
import {
	type CustomProperty,
	propertyType,
} from "@/lib/paper/custom-properties-store";
import { openExternalUrl } from "@/lib/platform/open-external";
import {
	type TagColorId,
	tagChipStyle,
	tagSwatchStyle,
} from "@/lib/ui/tag-colors";

function parseStandaloneHttpUrl(value: string): string | null {
	const trimmed = value.trim();
	if (!/^https?:\/\/\S+$/i.test(trimmed)) return null;
	try {
		const url = new URL(trimmed);
		return url.protocol === "http:" || url.protocol === "https:"
			? url.href
			: null;
	} catch {
		return null;
	}
}

function SelectOptionBadge({
	property,
	optionId,
}: {
	property: CustomProperty;
	optionId: string | undefined;
}) {
	const option = property.options.find((o) => o.id === optionId);
	if (!option) {
		return <span className="text-muted-foreground/50 text-xs italic">—</span>;
	}
	return (
		<span
			className="inline-flex max-w-full items-center gap-1.5 truncate rounded-full px-2 py-0.5 font-medium text-[11px]"
			style={tagChipStyle(option.color as TagColorId | null)}
		>
			{option.color ? (
				<span
					className="size-1.5 shrink-0 rounded-full"
					style={tagSwatchStyle(option.color as TagColorId | null)}
				/>
			) : null}
			<span className="truncate">{option.name}</span>
		</span>
	);
}

function TextFieldDisplay({ value }: { value: string }) {
	const href = parseStandaloneHttpUrl(value);
	if (href) {
		const label = value.replace(/^https?:\/\//i, "");
		return (
			<button
				type="button"
				onClick={(e) => {
					e.stopPropagation();
					openExternalUrl(href);
				}}
				className="inline-flex max-w-full items-center gap-1 text-left font-medium text-primary text-xs hover:underline"
			>
				<span className="truncate">{label}</span>
				<ExternalLink className="size-3 shrink-0 opacity-75" aria-hidden />
			</button>
		);
	}
	return (
		<p className="text-foreground/90 text-xs leading-relaxed whitespace-pre-wrap break-words">
			{value}
		</p>
	);
}

export function CardBackInspector({
	paper,
	selectedProperties,
	flipped,
	canEdit,
	editingBack,
	editingPropId,
	onStartEditBack,
	onEditProp,
	onSelectPopoverOpenChange,
}: {
	paper: PaperMetadata;
	selectedProperties: CustomProperty[];
	flipped: boolean;
	canEdit: boolean;
	editingBack: boolean;
	editingPropId: string | null;
	onStartEditBack: () => void;
	onEditProp: (id: string | null) => void;
	onSelectPopoverOpenChange: (open: boolean) => void;
}) {
	const { t } = useTranslation(["sidebar", "common"]);

	const { compactProps, blockProps } = useMemo(() => {
		const compact: CustomProperty[] = [];
		const block: CustomProperty[] = [];
		for (const prop of selectedProperties) {
			if (!editingBack && !propertyLabel(paper, prop).trim()) continue;
			if (propertyType(prop) === "select") compact.push(prop);
			else block.push(prop);
		}
		return { compactProps: compact, blockProps: block };
	}, [selectedProperties, paper, editingBack]);

	if (compactProps.length === 0 && blockProps.length === 0) {
		return (
			<div className="flex min-h-0 flex-1 flex-col items-center justify-center gap-2 px-4 pb-6 text-center">
				<span className="text-muted-foreground text-xs">
					{t("papersLibrary.cardBackEmpty")}
				</span>
				{canEdit ? (
					<Button
						type="button"
						variant="outline"
						size="xs"
						onClick={(e) => {
							e.stopPropagation();
							onStartEditBack();
						}}
					>
						<Pencil className="size-3" aria-hidden />
						{t("common:edit")}
					</Button>
				) : null}
			</div>
		);
	}

	return (
		<div
			data-card-back-scroll
			tabIndex={flipped ? 0 : -1}
			className="agentero-scroll min-h-0 flex-1 overflow-y-auto overscroll-contain px-3.5 pt-3 pb-11 select-text [mask-image:linear-gradient(to_bottom,black_84%,transparent_100%)]"
		>
			{compactProps.length > 0 ? (
				<dl className="divide-y divide-border/50">
					{compactProps.map((prop) => {
						const rawVal = paper.custom_props?.[prop.id];
						return (
							<div
								key={prop.id}
								className="flex items-center justify-between gap-2.5 py-1.5 first:pt-0"
							>
								<dt
									className="max-w-[46%] shrink-0 truncate font-medium text-[11px] text-muted-foreground"
									title={prop.name}
								>
									{prop.name}
								</dt>
								<dd className="min-w-0 text-right">
									{canEdit && paper.path ? (
										<SelectCell
											paperPath={paper.path}
											property={prop}
											selectedOptionId={rawVal}
											onOpenChange={onSelectPopoverOpenChange}
											trigger={
												<button
													type="button"
													onClick={(e) => e.stopPropagation()}
													aria-label={prop.name}
													className="inline-flex max-w-full cursor-pointer items-center rounded-full outline-none transition-opacity hover:opacity-85 focus-visible:ring-1 focus-visible:ring-ring"
												>
													<SelectOptionBadge
														property={prop}
														optionId={rawVal}
													/>
												</button>
											}
										/>
									) : (
										<SelectOptionBadge property={prop} optionId={rawVal} />
									)}
								</dd>
							</div>
						);
					})}
				</dl>
			) : null}

			{blockProps.length > 0 ? (
				<div
					className={cn(
						"space-y-2.5",
						compactProps.length > 0 &&
							"mt-2.5 border-t border-border/50 pt-2.5",
					)}
				>
					{blockProps.map((prop) => {
						const rawVal = paper.custom_props?.[prop.id] ?? "";
						const isEditingThis = canEdit && editingPropId === prop.id;
						return (
							<div key={prop.id} className="group/field">
								<div className="mb-1 flex items-center justify-between gap-1.5">
									<span
										className="truncate font-medium text-[11px] text-muted-foreground"
										title={prop.name}
									>
										{prop.name}
									</span>
									{canEdit && !isEditingThis ? (
										<button
											type="button"
											onClick={(e) => {
												e.stopPropagation();
												onEditProp(prop.id);
											}}
											aria-label={t("common:edit")}
											title={t("common:edit")}
											className="inline-flex size-5 shrink-0 cursor-pointer items-center justify-center rounded text-muted-foreground opacity-0 transition-opacity hover:bg-accent hover:text-foreground group-hover/field:opacity-100 focus-visible:opacity-100 [@media(hover:none)]:opacity-100"
										>
											<Pencil className="size-3" aria-hidden />
										</button>
									) : null}
								</div>
								{isEditingThis && paper.path ? (
									<TextCellEditor
										paperPath={paper.path}
										property={prop}
										value={rawVal}
										multiline
										placeholder={t("papersLibrary.cardBackAddValue")}
										onClose={() => onEditProp(null)}
									/>
								) : rawVal ? (
									<TextFieldDisplay value={rawVal} />
								) : canEdit ? (
									<button
										type="button"
										onClick={(e) => {
											e.stopPropagation();
											onEditProp(prop.id);
										}}
										className="w-full cursor-text rounded-md border border-dashed border-border/70 px-2 py-1 text-left text-muted-foreground/75 text-xs transition-colors hover:border-border hover:bg-muted/40 hover:text-muted-foreground"
									>
										{t("papersLibrary.cardBackAddValue")}
									</button>
								) : null}
							</div>
						);
					})}
				</div>
			) : null}
		</div>
	);
}
