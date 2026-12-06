"use client"

import { Function_useDeviceReportOnLibrary } from "@/app/device_report_client"
import { PageContext, Type_panelSession } from "@/app/painel/layout_context"
import { Component_ContentViewerModalClient } from "@/component/shared/content_viewer_modal_client"
import {
	Type_backendCollege,
	Type_backendContentBiblioteca,
	Type_backendCourse,
	Type_backendStudentUsarCreditoResponse
} from "@/env"
import {
	Button,
	Modal,
	ModalBody,
	ModalContent,
	ModalFooter,
	ModalHeader,
	Spinner
} from "@nextui-org/react"
import {
	ArrowLeft,
	ArrowRight,
	Building2,
	Check,
	Clock3,
	Eye,
	FileText,
	FilePlus2,
	GraduationCap,
	LibraryBig,
	RefreshCw,
	ShoppingCart,
	Ticket,
	Trophy
} from "lucide-react"
import { useRouter } from "next/navigation"
import { useCallback, useContext, useEffect, useMemo, useRef, useState } from "react"

const Const_studentSessionStorageKey = "somente_alunos_student_session_v1"
const Const_featuredTimeWindowMs = 3 * 24 * 60 * 60 * 1000
const Const_futureContentMinimumOffsetMs = 24 * 60 * 60 * 1000
const Const_oldContentInitialVisibleCount = 5
const Const_oldContentLoadMoreStep = 3

const Const_syncPollIntervalMs = 1500
const Const_syncCompleteHoldMs = 650

const Const_syncStepsMs: Record<number, number> = {
	0: 0,
	5: 1000,
	10: 900,
	15: 800,
	20: 700,
	25: 600,
	30: 500,
	35: 400,
	40: 300,
	45: 350,
	50: 450,
	55: 550,
	60: 600,
	65: 800,
	70: 1_200,
	75: 1_800,
	80: 2_600,
	85: 3_600,
	90: 5_200,
	92: 7_000,
	94: 9_200,
	96: 12_000,
	98: 15_400,
	100: 19_400
}

const Const_syncTimeline = Object.entries(Const_syncStepsMs)
	.map(([Parameter_percent, Parameter_stepMs]) => ({
		percent: Number(Parameter_percent),
		stepMs: Parameter_stepMs,
	}))
	.sort((Parameter_a, Parameter_b) => Parameter_a.percent - Parameter_b.percent)
	.reduce<Array<{ percent: number; atMs: number }>>((Parameter_list, Parameter_step) => {
		const Const_previousMs = Parameter_list.length > 0 ? Parameter_list[Parameter_list.length - 1].atMs : 0
		Parameter_list.push({
			percent: Parameter_step.percent,
			atMs: Const_previousMs + Parameter_step.stepMs,
		})
		return Parameter_list
	}, [])

const Const_syncDurationMs = Const_syncTimeline[Const_syncTimeline.length - 1].atMs

const Function_syncCurve = (Parameter_elapsedMs: number): number => {
	const Const_first = Const_syncTimeline[0]
	const Const_last = Const_syncTimeline[Const_syncTimeline.length - 1]

	if (Parameter_elapsedMs <= Const_first.atMs) {
		return Const_first.percent
	}
	if (Parameter_elapsedMs >= Const_last.atMs) {
		return Const_last.percent
	}

	for (let Let_index = 1; Let_index < Const_syncTimeline.length; Let_index += 1) {
		const Const_to = Const_syncTimeline[Let_index]
		if (Parameter_elapsedMs > Const_to.atMs) {
			continue
		}

		const Const_from = Const_syncTimeline[Let_index - 1]
		const Const_spanMs = Const_to.atMs - Const_from.atMs
		if (Const_spanMs <= 0) {
			return Const_to.percent
		}

		const Const_t = (Parameter_elapsedMs - Const_from.atMs) / Const_spanMs
		return Const_from.percent + (Const_to.percent - Const_from.percent) * Const_t
	}

	return Const_last.percent
}

type Type_libraryDisplayContent = {
	content_uuid: string;
	content_update: string;
	name_content: string;
	owner_student_uuid: string;
	old_price_content: number;
	current_price_content: number;
	verified_content: 0 | 1;
	is_available_now: boolean;
	prevision_iso: string | null;
	is_acquired_content: boolean;
	has_preview_file: boolean;
	has_full_file: boolean;
	raw_content: Type_backendContentBiblioteca | null;
}

function Function_saveSessionOnStorage(Parameter_session: Type_panelSession): void {
	if (typeof localStorage === "undefined") {
		return
	}

	localStorage.setItem(Const_studentSessionStorageKey, JSON.stringify(Parameter_session))
}

function Function_getCollegeArraySignature(Parameter_collegeArray: Type_backendCollege[]): string {
	return JSON.stringify(Parameter_collegeArray.map((Parameter_single) => ([
		Parameter_single.college_uuid,
		Parameter_single.name_college,
		Parameter_single.svg_college ?? null
	])))
}

function Function_getCourseArraySignature(Parameter_courseArray: Type_backendCourse[]): string {
	return JSON.stringify(Parameter_courseArray.map((Parameter_single) => ([
		Parameter_single.course_uuid,
		Parameter_single.name_course,
		Parameter_single.college_uuid_course,
		Parameter_single.svg_course ?? null
	])))
}

function Function_moveSuggestionToPosition<ParameterType_item>(
	Parameter_array: ParameterType_item[],
	Parameter_findSuggestion: (Parameter_single: ParameterType_item) => boolean,
	Parameter_indexTarget: number
): ParameterType_item[] {
	if (Parameter_array.length <= 1) {
		return Parameter_array
	}

	const Const_indexSuggestion = Parameter_array.findIndex(Parameter_findSuggestion)
	if (Const_indexSuggestion < 0) {
		return Parameter_array
	}

	const Const_indexTarget = Math.max(0, Math.min(Parameter_indexTarget, Parameter_array.length - 1))
	if (Const_indexSuggestion === Const_indexTarget) {
		return Parameter_array
	}

	const Const_array = [...Parameter_array]
	const [Const_itemSuggestion] = Const_array.splice(Const_indexSuggestion, 1)
	Const_array.splice(Const_indexTarget, 0, Const_itemSuggestion)
	return Const_array
}

function Function_renderInstitutionVisual(
	Parameter_name: string,
	Parameter_svgOrUrl: string | null,
	Parameter_kind: "college" | "course"
): JSX.Element {
	const Const_value = typeof Parameter_svgOrUrl === "string" ? Parameter_svgOrUrl.trim() : ""

	if (!Const_value) {
		return (
			<div className="text-default-500">
				{Parameter_kind === "college" ? <Building2 size={20} /> : <GraduationCap size={20} />}
			</div>
		)
	}

	if (Const_value.startsWith("<svg")) {
		return (
			<div
				className="h-6 w-6 text-default-700 [&_svg]:h-6 [&_svg]:w-6"
				dangerouslySetInnerHTML={{ __html: Const_value }}
			/>
		)
	}

	return (
		<img
			src={Const_value}
			alt={Parameter_name}
			className="h-6 w-6 object-contain"
		/>
	)
}

function Function_formatCurrencyBRL(Parameter_value: number): string {
	return `R$ ${Parameter_value.toFixed(2).replace(".", ",")}`
}

function Function_getStudentAlias(Parameter_studentUuid: string): string {
	return `@${(Parameter_studentUuid || "").split("-")[0] || "anonimo"}`
}

function Function_getAvailabilityLabel(
	Parameter_content: Type_libraryDisplayContent,
	Parameter_nowMs: number
): string {
	if (!Parameter_content.prevision_iso) {
		return "Disponível em breve"
	}

	const Const_previsionMs = new Date(Parameter_content.prevision_iso).getTime()
	const Const_isInvalidDate = Number.isNaN(Const_previsionMs)
	if (Const_isInvalidDate) {
		return "Disponível em breve"
	}

	const Const_diffMs = Const_previsionMs - Parameter_nowMs
	if (Const_diffMs <= 0) {
		return "Disponível em breve"
	}

	const Const_hoursLeft = Math.max(1, Math.ceil(Const_diffMs / (1000 * 60 * 60)))

	if (Const_hoursLeft <= 48) {
		return `Previsão, até ${Const_hoursLeft} horas (${new Date(Parameter_content.prevision_iso).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' })})`
	}
	return `Previsão, ${new Date(Parameter_content.prevision_iso).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric' })}`
}

function Function_getContentUpdateMs(Parameter_content: Type_libraryDisplayContent): number {
	const Const_updateValue = Parameter_content.content_update.trim()
	const Const_sqlDateMatch = Const_updateValue.match(/^(\d{4,})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2}):(\d{2})/)
	if (Const_sqlDateMatch) {
		const [
			,
			Const_year,
			Const_month,
			Const_day,
			Const_hour,
			Const_minute,
			Const_second
		] = Const_sqlDateMatch
		const Const_updateMs = new Date(
			Number(Const_year),
			Number(Const_month) - 1,
			Number(Const_day),
			Number(Const_hour),
			Number(Const_minute),
			Number(Const_second)
		).getTime()
		return Number.isNaN(Const_updateMs) ? 0 : Const_updateMs
	}

	const Const_updateMs = new Date(Const_updateValue).getTime()
	return Number.isNaN(Const_updateMs) ? 0 : Const_updateMs
}

function Function_getContentUpdateSupportLabel(Parameter_contentUpdate: string): string {
	const Const_updateValue = Parameter_contentUpdate.trim()
	const Const_sqlDateMatch = Const_updateValue.match(/^(\d{4,})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2}):(\d{2})/)

	// O D1 grava content_update com CURRENT_TIMESTAMP, ou seja, em UTC.
	const Const_updateDate = Const_sqlDateMatch
		? new Date(Date.UTC(
			Number(Const_sqlDateMatch[1]),
			Number(Const_sqlDateMatch[2]) - 1,
			Number(Const_sqlDateMatch[3]),
			Number(Const_sqlDateMatch[4]),
			Number(Const_sqlDateMatch[5]),
			Number(Const_sqlDateMatch[6])
		))
		: new Date(Const_updateValue)

	if (Number.isNaN(Const_updateDate.getTime())) {
		return Const_updateValue
	}

	return Const_updateDate.toLocaleString("pt-BR", {
		timeZone: "America/Sao_Paulo",
		day: "2-digit",
		month: "2-digit",
		year: "numeric",
		hour: "2-digit",
		minute: "2-digit",
		hour12: false
	}).replace(", ", " - ")
}

function Function_isContentUpdateAtLeastOneDayInFuture(
	Parameter_content: Type_libraryDisplayContent,
	Parameter_nowMs: number
): boolean {
	const Const_updateMs = Function_getContentUpdateMs(Parameter_content)
	if (Const_updateMs <= 0) {
		return false
	}

	return Const_updateMs - Parameter_nowMs >= Const_futureContentMinimumOffsetMs
}

function Function_hasOldPriceContent(Parameter_content: Type_libraryDisplayContent): boolean {
	return (
		typeof Parameter_content.old_price_content === "number" &&
		Parameter_content.old_price_content > 0 &&
		Parameter_content.old_price_content !== Parameter_content.current_price_content
	)
}

function Function_isFreeContent(Parameter_content: Type_libraryDisplayContent): boolean {
	return Parameter_content.current_price_content <= 0
}

function Function_isPrevisionContent(Parameter_content: Type_libraryDisplayContent): boolean {
	return !Parameter_content.is_available_now
}

function Function_hasValidPrevisionDate(Parameter_content: Type_libraryDisplayContent): boolean {
	if (!Parameter_content.prevision_iso) {
		return false
	}

	return !Number.isNaN(new Date(Parameter_content.prevision_iso).getTime())
}

function Function_isLiveContent(Parameter_content: Type_libraryDisplayContent): boolean {
	return Parameter_content.is_available_now || Function_hasValidPrevisionDate(Parameter_content)
}

function Function_isGhostContent(Parameter_content: Type_libraryDisplayContent): boolean {
	return !Function_isLiveContent(Parameter_content)
}

function Function_getLibraryContentPriority(Parameter_content: Type_libraryDisplayContent): number {
	if (Function_isPrevisionContent(Parameter_content)) {
		return 3
	}

	if (Parameter_content.is_acquired_content) {
		return 0
	}

	if (Function_hasOldPriceContent(Parameter_content)) {
		return 1
	}

	return 2
}

function Function_sortLibraryFeaturedContentArray(
	Parameter_contentArray: Type_libraryDisplayContent[]
): Type_libraryDisplayContent[] {
	const Const_nowMs = Date.now()

	return [...Parameter_contentArray].sort((Parameter_previous, Parameter_next) => {
		const Const_previousUpdateMs = Function_getContentUpdateMs(Parameter_previous)
		const Const_nextUpdateMs = Function_getContentUpdateMs(Parameter_next)
		const Const_previousIsFuture = Function_isContentUpdateAtLeastOneDayInFuture(Parameter_previous, Const_nowMs)
		const Const_nextIsFuture = Function_isContentUpdateAtLeastOneDayInFuture(Parameter_next, Const_nowMs)

		if (Const_previousIsFuture !== Const_nextIsFuture) {
			return Const_previousIsFuture ? 1 : -1
		}

		if (Const_previousIsFuture && Const_nextIsFuture) {
			return Const_nextUpdateMs - Const_previousUpdateMs
		}

		const Const_previousPriority = Function_getLibraryContentPriority(Parameter_previous)
		const Const_nextPriority = Function_getLibraryContentPriority(Parameter_next)
		if (Const_previousPriority !== Const_nextPriority) {
			return Const_previousPriority - Const_nextPriority
		}

		if (Const_previousUpdateMs !== Const_nextUpdateMs) {
			return Const_nextUpdateMs - Const_previousUpdateMs
		}

		return Parameter_next.verified_content - Parameter_previous.verified_content
	})
}

function Function_sortLibraryOldContentArray(
	Parameter_contentArray: Type_libraryDisplayContent[]
): Type_libraryDisplayContent[] {
	return [...Parameter_contentArray].sort((Parameter_previous, Parameter_next) => {
		return Function_getContentUpdateMs(Parameter_next) - Function_getContentUpdateMs(Parameter_previous)
	})
}

export default function Page_Library(): JSX.Element {
	const Const_router = useRouter()
	const {
		session: isSession,
		setSession,
		libraryContentArray: isLibraryContentArray,
		libraryBuyer: isLibraryBuyer,
		libraryCredit: isLibraryCredit,
		refreshLibrary
	} = useContext(PageContext)

	// Unico ponto do site que reporta celular-ou-computador: entrada na biblioteca com JWT ja valido.
	Function_useDeviceReportOnLibrary(!!isSession)

	const [isPageLoading, setPageLoading] = useState(true)
	const [isNavigationLoadingTarget, setNavigationLoadingTarget] = useState("")
	const [isCartActionLoadingUuid, setCartActionLoadingUuid] = useState("")

	const [isSelectionModalOpen, setSelectionModalOpen] = useState(false)
	const [isSelectionModalMode, setSelectionModalMode] = useState<"mandatory" | "manual">("mandatory")
	const [isSelectionModalStep, setSelectionModalStep] = useState<"college" | "course">("college")
	const [isSelectionStepLoading, setSelectionStepLoading] = useState(false)
	const [isSelectionModalError, setSelectionModalError] = useState("")

	const [isCollegeArray, setCollegeArray] = useState<Type_backendCollege[]>([])
	const [isCourseArray, setCourseArray] = useState<Type_backendCourse[]>([])
	const [isCourseArrayCollegeUuid, setCourseArrayCollegeUuid] = useState("")
	const [isSelectedCollegeUuid, setSelectedCollegeUuid] = useState("")
	const [isSelectedCourseUuid, setSelectedCourseUuid] = useState("")
	// Item que o aluno ja clicou uma vez na etapa atual: um segundo clique nele vale como Continuar/Finalizar,
	// para quem nao consegue enxergar o botao do rodape em telas pequenas.
	const [isConfirmArmedUuid, setConfirmArmedUuid] = useState("")

	const [isViewerModalOpen, setViewerModalOpen] = useState(false)
	const [isViewerLoading, setViewerLoading] = useState(false)
	const [isViewerError, setViewerError] = useState("")
	const [isViewerItem, setViewerItem] = useState<Type_backendContentBiblioteca | null>(null)
	const [isViewerFileUrl, setViewerFileUrl] = useState("")
	const [isViewerDownloadLoading, setViewerDownloadLoading] = useState(false)
	const [isPressedLibraryCardUuid, setPressedLibraryCardUuid] = useState("")
	const [isOldContentVisibleCount, setOldContentVisibleCount] = useState(Const_oldContentInitialVisibleCount)

	const [isCreditModalOpen, setCreditModalOpen] = useState(false)
	const [isCreditModalStep, setCreditModalStep] = useState<"confirm" | "loading" | "done">("confirm")
	const [isCreditModalContent, setCreditModalContent] = useState<Type_backendContentBiblioteca | null>(null)
	const [isCreditModalError, setCreditModalError] = useState("")

	const [isSyncActive, setSyncActive] = useState(false)
	const [isSyncProgress, setSyncProgress] = useState(0)

	const isViewerFileUrlRef = useRef("")
	const isCatalogRefreshBusyRef = useRef(false)

	const syncRafRef = useRef<number | null>(null)
	const syncPollIntervalRef = useRef<ReturnType<typeof setInterval> | null>(null)
	const syncFinishTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null)
	const syncStartMsRef = useRef(0)
	const syncProgressRef = useRef(0)
	const syncBarRef = useRef<HTMLDivElement | null>(null)
	const syncLabelRef = useRef<HTMLDivElement | null>(null)
	const baselineLiveUuidsRef = useRef<Set<string>>(new Set())
	const syncPollBusyRef = useRef(false)
	const syncHasStartedRef = useRef(false)
	const syncFinishingRef = useRef(false)

	const isAllContentUnlocked = useMemo(() => isSession?.student?.isAllContentUnlocked === true, [isSession?.student?.isAllContentUnlocked])

	const isNeedSuggestionFlow = useMemo(() => {
		return !!isSession?.student?.is_suggested_information_student
	}, [isSession])

	const isShouldPreselectBySession = useMemo(() => {
		if (!isSession) {
			return false
		}

		return !isSession.student.is_suggested_information_student
	}, [isSession])

	const isShouldPutSuggestionSecond = useMemo(() => {
		return !!isSession?.student?.is_suggested_information_student
	}, [isSession])

	const isDisplayCollegeArray = useMemo(() => {
		if (!isSession || !isSession.student.college_uuid_student) {
			return isCollegeArray
		}

		return Function_moveSuggestionToPosition(
			isCollegeArray,
			(Parameter_single) => Parameter_single.college_uuid === isSession.student.college_uuid_student,
			4
		)
	}, [isCollegeArray, isSession])

	const isDisplayCourseArray = useMemo(() => {
		if (
			!isSession ||
			!isSession.student.course_uuid_student
		) {
			return isCourseArray
		}

		return Function_moveSuggestionToPosition(
			isCourseArray,
			(Parameter_single) => Parameter_single.course_uuid === isSession.student.course_uuid_student,
			1
		)
	}, [isCourseArray, isSession])

	const isLibraryContentDisplayArray = useMemo(() => {
		return isLibraryContentArray.map((Parameter_single) => ({
			content_uuid: Parameter_single.content_uuid,
			content_update: Parameter_single.content_update,
			name_content: Parameter_single.name_content,
			owner_student_uuid: Parameter_single.student_uuid_content,
			old_price_content: Parameter_single.old_price_content ?? Parameter_single.current_price_content,
			current_price_content: Parameter_single.current_price_content,
			verified_content: Parameter_single.verified_content,
			is_available_now: Parameter_single.isAcquiredContent
				? !!Parameter_single.full_file_uuid_content
				: !!Parameter_single.preview_file_uuid_content,
			prevision_iso: Parameter_single.prevision_content || null,
			is_acquired_content: Parameter_single.isAcquiredContent,
			has_preview_file: !!Parameter_single.preview_file_uuid_content,
			has_full_file: !!Parameter_single.full_file_uuid_content,
			raw_content: Parameter_single
		}))
	}, [isLibraryContentArray])

	const isLibrarySummaryCollegeName = useMemo(() => {
		const Const_collegeUuid = isSelectedCollegeUuid || isSession?.student?.college_uuid_student || ""
		const Const_collegeFound = isCollegeArray.find((Parameter_single) => Parameter_single.college_uuid === Const_collegeUuid)
		return Const_collegeFound?.name_college || ""
	}, [isSelectedCollegeUuid, isSession, isCollegeArray])

	const isLibrarySummaryCourseName = useMemo(() => {
		const Const_courseUuid = isSelectedCourseUuid || isSession?.student?.course_uuid_student || ""
		const Const_courseFound = isCourseArray.find((Parameter_single) => Parameter_single.course_uuid === Const_courseUuid)
		return Const_courseFound?.name_course || ""
	}, [isSelectedCourseUuid, isSession, isCourseArray])

	const isLibraryGroupedContent = useMemo(() => {
		const Const_featuredArray: Type_libraryDisplayContent[] = []
		const Const_oldArray: Type_libraryDisplayContent[] = []
		const Const_nowMs = Date.now()
		const Const_featuredThresholdMs = Const_nowMs - Const_featuredTimeWindowMs

		for (const Let_contentSingle of isLibraryContentDisplayArray) {
			const Const_updateMs = Function_getContentUpdateMs(Let_contentSingle)
			if (Const_updateMs > 0 && Const_updateMs >= Const_featuredThresholdMs) {
				Const_featuredArray.push(Let_contentSingle)
			}
			else {
				Const_oldArray.push(Let_contentSingle)
			}
		}

		return {
			featured: Function_sortLibraryFeaturedContentArray(Const_featuredArray),
			old: Function_sortLibraryOldContentArray(Const_oldArray)
		}
	}, [isLibraryContentDisplayArray])

	const isLibraryOldVisibleContentArray = useMemo(() => {
		return isLibraryGroupedContent.old.slice(0, isOldContentVisibleCount)
	}, [isLibraryGroupedContent.old, isOldContentVisibleCount])

	const isHasMoreOldContent = isLibraryGroupedContent.old.length > isOldContentVisibleCount

	const isFeaturedHasLiveContent = useMemo(() => {
		return isLibraryGroupedContent.featured.some(Function_isLiveContent)
	}, [isLibraryGroupedContent.featured])

	const isLiveUuidSet = useMemo(() => {
		return new Set(
			isLibraryContentDisplayArray
				.filter(Function_isLiveContent)
				.map((Parameter_single) => Parameter_single.content_uuid)
		)
	}, [isLibraryContentDisplayArray])

	const Function_clearViewerFileUrl = useCallback(() => {
		isViewerFileUrlRef.current = ""
		setViewerFileUrl("")
	}, [])

	const Function_fetchCollegeArray = useCallback(async (): Promise<Type_backendCollege[]> => {
		const Const_response = await fetch(`${process.env.NEXT_PUBLIC_Env_urlApiBackend}/get/student-or-admin/faculdade/todas`, {
			credentials: "include"
		})
		if (!Const_response.ok) {
			if (Const_response.status === 451) {
				Const_router.push("/entrar")
				return []
			}

			throw new Error("Falha ao buscar faculdades")
		}

		const Const_responseBody = await Const_response.json() as { collegeArray?: Type_backendCollege[] }
		return Array.isArray(Const_responseBody.collegeArray) ? Const_responseBody.collegeArray : []
	}, [Const_router])

	const Function_fetchCourseArray = useCallback(async (Parameter_collegeUuid: string): Promise<Type_backendCourse[]> => {
		const Const_response = await fetch(
			`${process.env.NEXT_PUBLIC_Env_urlApiBackend}/get/student-or-admin/curso/especifico?college_uuid_course=${encodeURIComponent(Parameter_collegeUuid)}`,
			{ credentials: "include" }
		)
		if (!Const_response.ok) {
			if (Const_response.status === 451) {
				Const_router.push("/entrar")
				return []
			}

			throw new Error("Falha ao buscar cursos")
		}

		const Const_responseBody = await Const_response.json() as { courseArray?: Type_backendCourse[] }
		return Array.isArray(Const_responseBody.courseArray) ? Const_responseBody.courseArray : []
	}, [Const_router])

	const Function_loadCourseArrayByCollege = useCallback(async (
		Parameter_collegeUuid: string,
		Parameter_preferredCourseUuid?: string
	): Promise<Type_backendCourse[]> => {
		if (!Parameter_collegeUuid) {
			setCourseArray([])
			setCourseArrayCollegeUuid("")
			setSelectedCourseUuid("")
			return []
		}

		const Const_courseArray = await Function_fetchCourseArray(Parameter_collegeUuid)
		setCourseArray(Const_courseArray)
		setCourseArrayCollegeUuid(Parameter_collegeUuid)

		const Const_preferredCourse = Parameter_preferredCourseUuid || ""
		const Const_hasPreferredCourse = Const_courseArray.some(
			(Parameter_single) => Parameter_single.course_uuid === Const_preferredCourse
		)

		if (Const_hasPreferredCourse) {
			setSelectedCourseUuid(Const_preferredCourse)
		}
		else {
			setSelectedCourseUuid("")
		}

		return Const_courseArray
	}, [Function_fetchCourseArray])

	const Function_refreshCatalogSilently = useCallback(async (): Promise<void> => {
		if (!isSession || isCatalogRefreshBusyRef.current || (isSelectionModalOpen && isSelectionModalMode === "manual")) {
			return
		}

		try {
			isCatalogRefreshBusyRef.current = true

			const Const_collegeArray = await Function_fetchCollegeArray()
			const Const_collegeUuidSession = isSession.student.college_uuid_student || ""
			const Const_courseUuidSession = isSession.student.course_uuid_student || ""
			const Const_courseArray = Const_collegeUuidSession
				? await Function_fetchCourseArray(Const_collegeUuidSession)
				: []

			setCollegeArray((Parameter_previousCollegeArray) => (
				Function_getCollegeArraySignature(Parameter_previousCollegeArray) === Function_getCollegeArraySignature(Const_collegeArray)
					? Parameter_previousCollegeArray
					: Const_collegeArray
			))
			setCourseArray((Parameter_previousCourseArray) => (
				Function_getCourseArraySignature(Parameter_previousCourseArray) === Function_getCourseArraySignature(Const_courseArray)
					? Parameter_previousCourseArray
					: Const_courseArray
			))
			setCourseArrayCollegeUuid((Parameter_previousCollegeUuid) => (
				Parameter_previousCollegeUuid === Const_collegeUuidSession
					? Parameter_previousCollegeUuid
					: Const_collegeUuidSession
			))

			if (isShouldPreselectBySession) {
				setSelectedCollegeUuid(Const_collegeUuidSession)
				setSelectedCourseUuid(
					Const_courseArray.some((Parameter_single) => Parameter_single.course_uuid === Const_courseUuidSession)
						? Const_courseUuidSession
						: ""
				)
			}

			setSession((Parameter_previousSession) => {
				if (!Parameter_previousSession || Parameter_previousSession.student.student_uuid !== isSession.student.student_uuid) {
					return Parameter_previousSession
				}

				const Const_hasSameCollegeArray = Function_getCollegeArraySignature(Parameter_previousSession.collegeArray) === Function_getCollegeArraySignature(Const_collegeArray)
				const Const_hasSameCourseArray = Function_getCourseArraySignature(Parameter_previousSession.courseArray) === Function_getCourseArraySignature(Const_courseArray)
				if (Const_hasSameCollegeArray && Const_hasSameCourseArray) {
					return Parameter_previousSession
				}

				const Const_nextSession: Type_panelSession = {
					...Parameter_previousSession,
					collegeArray: Const_collegeArray,
					courseArray: Const_courseArray
				}
				Function_saveSessionOnStorage(Const_nextSession)
				return Const_nextSession
			})
		}
		catch {
			// Revalidacao silenciosa: falha de rede nao deve travar a biblioteca ja carregada.
		}
		finally {
			isCatalogRefreshBusyRef.current = false
		}
	}, [
		isSession,
		isSelectionModalOpen,
		isSelectionModalMode,
		isShouldPreselectBySession,
		Function_fetchCollegeArray,
		Function_fetchCourseArray,
		setSession
	])

	const Function_openSelectionModal = useCallback((
		Parameter_mode: "mandatory" | "manual",
		Parameter_isCourseArrayReady?: boolean
	) => {
		if (!isSession) {
			return
		}

		const Const_shouldPreselectBySession = !isSession.student.is_suggested_information_student
		const Const_suggestedCollegeUuid = isSession.student.college_uuid_student || ""

		// Aluno sugerido que ja tem faculdade sugerida entra direto na etapa de curso; a etapa de faculdade continua acessivel pelo Voltar.
		const Const_shouldSkipCollegeStep = (
			Parameter_mode === "mandatory" &&
			!Const_shouldPreselectBySession &&
			!!Const_suggestedCollegeUuid &&
			Parameter_isCourseArrayReady === true
		)

		setSelectionModalMode(Parameter_mode)
		setSelectionModalStep(Const_shouldSkipCollegeStep ? "course" : "college")
		setSelectionStepLoading(false)
		setSelectionModalError("")
		setConfirmArmedUuid("")
		setSelectedCollegeUuid(
			Const_shouldPreselectBySession
				? Const_suggestedCollegeUuid
				: (Const_shouldSkipCollegeStep ? Const_suggestedCollegeUuid : "")
		)
		setSelectedCourseUuid(Const_shouldPreselectBySession ? (isSession.student.course_uuid_student || "") : "")
		setSelectionModalOpen(true)
	}, [isSession])

	const Function_closeSelectionModal = useCallback(() => {
		if (isSelectionModalMode === "mandatory") {
			return
		}

		setSelectionModalOpen(false)
		setSelectionModalStep("college")
		setSelectionModalError("")
		setConfirmArmedUuid("")
	}, [isSelectionModalMode])

	const Function_navigateWithFeedback = useCallback((Parameter_route: string, Parameter_target: string) => {
		if (isNavigationLoadingTarget) {
			return
		}

		setNavigationLoadingTarget(Parameter_target)
		Const_router.push(Parameter_route)
	}, [Const_router, isNavigationLoadingTarget])

	const Function_addContentToCartAndGo = useCallback(async (Parameter_content: Type_backendContentBiblioteca | null): Promise<void> => {
		if (!Parameter_content || isCartActionLoadingUuid || isNavigationLoadingTarget) {
			return
		}

		try {
			setViewerError("")
			setCartActionLoadingUuid(Parameter_content.content_uuid)

			const Const_response = await fetch(`${process.env.NEXT_PUBLIC_Env_urlApiBackend}/patch/student/carrinho`, {
				method: "PATCH",
				headers: { "content-type": "application/json; charset=utf-8" },
				credentials: "include",
				body: JSON.stringify({
					content: { content_uuid: Parameter_content.content_uuid },
					action: "add"
				})
			})

			if (!Const_response.ok) {
				if (Const_response.status === 451) {
					Const_router.push("/entrar")
					return
				}

				throw new Error("Falha ao adicionar conteúdo no carrinho")
			}

			setNavigationLoadingTarget("carrinho")
			Const_router.push("/carrinho")
		}
		catch {
			setViewerError("Não foi possível adicionar esse conteúdo no carrinho agora.")
		}
		finally {
			setCartActionLoadingUuid("")
		}
	}, [Const_router, isCartActionLoadingUuid, isNavigationLoadingTarget])

	const Function_openCreditModal = useCallback((Parameter_content: Type_backendContentBiblioteca | null): void => {
		if (!Parameter_content) {
			return
		}

		setCreditModalContent(Parameter_content)
		setCreditModalStep("confirm")
		setCreditModalError("")
		setCreditModalOpen(true)
	}, [])

	const Function_closeCreditModal = useCallback((): void => {
		// Enquanto o desbloqueio esta no ar, fechar deixaria o aluno sem saber se o credito foi gasto.
		if (isCreditModalStep === "loading") {
			return
		}

		setCreditModalOpen(false)
		setCreditModalError("")
	}, [isCreditModalStep])

	const Function_confirmUseCredit = useCallback(async (): Promise<void> => {
		if (!isCreditModalContent || isCreditModalStep === "loading") {
			return
		}

		const Const_content = isCreditModalContent

		try {
			setCreditModalError("")
			setCreditModalStep("loading")

			const Const_response = await fetch(`${process.env.NEXT_PUBLIC_Env_urlApiBackend}/post/student/usar-credito`, {
				method: "POST",
				headers: { "content-type": "application/json; charset=utf-8" },
				credentials: "include",
				body: JSON.stringify({ content_uuid: Const_content.content_uuid })
			})

			if (!Const_response.ok) {
				if (Const_response.status === 451) {
					Const_router.push("/entrar")
					return
				}

				// 462 e o unico codigo que significa "acabou o saldo": o backend recusou o debito porque
				// o credito ja tinha sido gasto em outra aba. Refaz a biblioteca para o saldo na tela
				// parar de mentir.
				if (Const_response.status === 462) {
					setCreditModalStep("confirm")
					setCreditModalError("Seus créditos acabaram.")
					refreshLibrary().catch(() => undefined)
					return
				}

				throw new Error("Falha ao desbloquear o conteúdo com crédito")
			}

			await Const_response.json() as Type_backendStudentUsarCreditoResponse

			// A propria biblioteca ja devolve isAcquiredContent atualizado e o novo saldo de uma vez.
			await refreshLibrary()

			setCreditModalStep("done")
		}
		catch {
			setCreditModalStep("confirm")
			setCreditModalError("Não foi possível desbloquear agora. Tente de novo.")
		}
	}, [Const_router, isCreditModalContent, isCreditModalStep, refreshLibrary])

	const Function_loadViewerFile = useCallback(async (Parameter_content: Type_backendContentBiblioteca): Promise<void> => {
		setViewerLoading(true)
		setViewerError("")

		// O iframe aponta direto para a URL da API (sem baixar/criar blob): mais simples e evita
		// esquisitices de blob no celular. O backend serve o HTML ja com o <script> medidor de altura
		// e o iframe roda com sandbox="allow-scripts", isolando o JS do aluno.
		// Nao ha mais pre-check de /get/student/sessao aqui: o JWT no cookie dura ~10 anos, e o
		// redirect ao /entrar em JWT expirado ja e garantido pela revalidacao de sessao do layout e
		// pelos refreshes de catalogo/biblioteca (todos tratam 451). Isso evita serializar um round-trip
		// so para abrir o conteudo.

		// full vs preview: mesma regra que o backend aplica pelo JWT. Aqui o modo entra na URL como
		// query param apenas para separar o cache do navegador (preview e full viram URLs distintas),
		// entao apos a compra o aluno passa a pedir type=full e nao ve o preview cacheado. O backend
		// continua decidindo o acesso so pela autenticacao; este param nunca autoriza nada.
		const Const_useFullContent = (
			isSession?.student.isAllContentUnlocked === true ||
			Parameter_content.isAcquiredContent === true ||
			Parameter_content.student_uuid_content === isSession?.student.student_uuid
		)
		const Const_contentMode = Const_useFullContent ? "full" : "preview"

		const Const_fileUrl = `${process.env.NEXT_PUBLIC_Env_urlApiBackend}/get/student/conteudo/file?content_uuid=${encodeURIComponent(Parameter_content.content_uuid)}&type=${Const_contentMode}`

		Function_clearViewerFileUrl()
		isViewerFileUrlRef.current = Const_fileUrl
		setViewerFileUrl(Const_fileUrl)
	}, [Function_clearViewerFileUrl, isSession])

	const Function_openViewer = useCallback(async (Parameter_content: Type_backendContentBiblioteca): Promise<void> => {
		try {
			setViewerItem(Parameter_content)
			setViewerModalOpen(true)
			await Function_loadViewerFile(Parameter_content)
		}
		catch {
			setViewerError("Não foi possível abrir o conteúdo agora.")
		}
		finally {
			setViewerLoading(false)
		}
	}, [Function_loadViewerFile])

	const Function_closeViewerModal = useCallback((): void => {
		setViewerModalOpen(false)
		setViewerItem(null)
		setViewerDownloadLoading(false)
		Function_clearViewerFileUrl()
	}, [Function_clearViewerFileUrl])

	useEffect(() => {
		setOldContentVisibleCount(Const_oldContentInitialVisibleCount)
	}, [isLibraryGroupedContent.old.length])

	const isAutoRefreshBusyRef = useRef(false)

	const Function_refreshLibrarySilently = useCallback(async (): Promise<void> => {
		if (isAutoRefreshBusyRef.current || isNeedSuggestionFlow || isSelectionModalOpen) {
			return
		}

		try {
			isAutoRefreshBusyRef.current = true
			await refreshLibrary()
		}
		catch {
			// Ignora erro transitório para não interromper a experiência.
		}
		finally {
			isAutoRefreshBusyRef.current = false
		}
	}, [isNeedSuggestionFlow, isSelectionModalOpen, refreshLibrary])

	// Pinta o progresso direto no DOM. Rodar isso a cada frame via setState
	// re-renderizaria a pagina inteira 60x por segundo e derrubaria frames — que e
	// justamente o que produz as micro-travadas na barra.
	const Function_paintSync = useCallback((Parameter_percent: number): void => {
		const Const_clamped = Math.min(Math.max(Parameter_percent, 0), 100)
		syncProgressRef.current = Const_clamped

		if (syncBarRef.current !== null) {
			syncBarRef.current.style.transform = `scaleX(${Const_clamped / 100})`
		}
		if (syncLabelRef.current !== null) {
			syncLabelRef.current.textContent = `${Math.round(Const_clamped)}%`
		}
	}, [])

	const Function_finishSync = useCallback((): void => {
		if (syncFinishingRef.current) {
			return
		}
		syncFinishingRef.current = true

		if (syncRafRef.current !== null) {
			cancelAnimationFrame(syncRafRef.current)
			syncRafRef.current = null
		}
		if (syncPollIntervalRef.current !== null) {
			clearInterval(syncPollIntervalRef.current)
			syncPollIntervalRef.current = null
		}

		Function_paintSync(100)
		setSyncProgress(100)

		syncFinishTimeoutRef.current = setTimeout(() => {
			setSyncActive(false)
			syncProgressRef.current = 0
			setSyncProgress(0)
			syncFinishingRef.current = false
		}, Const_syncCompleteHoldMs)
	}, [Function_paintSync])

	useEffect(() => {
		if (isPageLoading || syncHasStartedRef.current || !isLibraryBuyer || isFeaturedHasLiveContent) {
			return
		}

		// Primeiro acesso: o sincronizar so comeca depois que o aluno responde o modal obrigatorio
		// de faculdade-e-curso. Quando ele finaliza, a sessao zera is_suggested_information_student,
		// este efeito roda de novo e o sincronizar arranca uma unica vez (syncHasStartedRef).
		if (isNeedSuggestionFlow) {
			return
		}

		syncHasStartedRef.current = true
		baselineLiveUuidsRef.current = new Set(isLiveUuidSet)
		// performance.now() e a mesma base de tempo do timestamp que o rAF entrega,
		// entao o elapsed nunca sai de sincronia com o frame que esta sendo pintado.
		syncStartMsRef.current = performance.now()
		syncFinishingRef.current = false
		syncProgressRef.current = 0
		setSyncProgress(0)
		setSyncActive(true)
	}, [isPageLoading, isLibraryBuyer, isFeaturedHasLiveContent, isLiveUuidSet, isNeedSuggestionFlow])

	useEffect(() => {
		if (!isSyncActive) {
			return
		}

		const Function_tick = (Parameter_nowMs: number): void => {
			const Const_elapsedMs = Parameter_nowMs - syncStartMsRef.current

			if (Const_elapsedMs >= Const_syncDurationMs) {
				Function_finishSync()
				return
			}

			Function_paintSync(Function_syncCurve(Const_elapsedMs))

			syncRafRef.current = requestAnimationFrame(Function_tick)
		}
		syncRafRef.current = requestAnimationFrame(Function_tick)

		syncPollIntervalRef.current = setInterval(() => {
			if (syncPollBusyRef.current) {
				return
			}
			syncPollBusyRef.current = true
			refreshLibrary()
				.catch(() => undefined)
				.finally(() => {
					syncPollBusyRef.current = false
				})
		}, Const_syncPollIntervalMs)

		return () => {
			if (syncRafRef.current !== null) {
				cancelAnimationFrame(syncRafRef.current)
				syncRafRef.current = null
			}
			if (syncPollIntervalRef.current !== null) {
				clearInterval(syncPollIntervalRef.current)
				syncPollIntervalRef.current = null
			}
		}
	}, [isSyncActive, refreshLibrary, Function_finishSync, Function_paintSync])

	useEffect(() => {
		if (!isSyncActive) {
			return
		}

		const Const_hasNewLiveContent = Array.from(isLiveUuidSet).some(
			(Parameter_uuid) => !baselineLiveUuidsRef.current.has(Parameter_uuid)
		)
		if (Const_hasNewLiveContent) {
			Function_finishSync()
		}
	}, [isSyncActive, isLiveUuidSet, Function_finishSync])

	// Limpeza final ao desmontar a pagina.
	useEffect(() => {
		return () => {
			if (syncRafRef.current !== null) {
				cancelAnimationFrame(syncRafRef.current)
			}
			if (syncPollIntervalRef.current !== null) {
				clearInterval(syncPollIntervalRef.current)
			}
			if (syncFinishTimeoutRef.current !== null) {
				clearTimeout(syncFinishTimeoutRef.current)
			}
		}
	}, [])

	const Function_downloadViewerFile = useCallback(async () => {
		// Validação inicial do novo ambiente (não precisamos mais validar url ou mime type)
		if (!isViewerItem || isViewerDownloadLoading) {
			return
		}

		try {
			// Ativa o loading do novo ambiente
			setViewerDownloadLoading(true)

			// Monta a URL para o seu novo endpoint forçando o download em PDF
			const Const_url = `${process.env.NEXT_PUBLIC_Env_urlApiBackend}/get/student/conteudo/file?content_uuid=${encodeURIComponent(isViewerItem.content_uuid)}&pdf_download=true`

			// Fetch com a mesma lógica do código antigo
			const res = await fetch(Const_url, {
				credentials: 'include'
			})

			if (!res.ok) throw new Error('Falha no download: ' + res.status)

			const buffer = await res.arrayBuffer()

			// Tenta extrair filename do header Content-Disposition (lógica antiga)
			let filename = 'download.pdf'
			try {
				const cd = res.headers.get('Content-Disposition') || res.headers.get('content-disposition');
				if (cd) {
					const match = cd.match(/filename\*?=(?:UTF-8'')?"?([^";]+)"?/); // suporta filename* and filename
					if (match && match[1]) {
						let filename = decodeURIComponent(match[1]);

						// Limpeza e formatação do nome do arquivo
						filename = filename
							// 1. Remove possíveis acentos (ex: á vira a, ç vira c)
							.normalize('NFD').replace(/[\u0300-\u036f]/g, '')
							// 2. Opcional: remove o 'Â' que costuma ser um erro de encode de caracteres como 'ª' ou 'º'
							.replace(/Â/g, '')
							// 3. Substitui TUDO que não for letra, número, ponto ou underscore por hífen (mata espaços, ª, etc)
							.replace(/[^a-zA-Z0-9_.]/g, '-')
							// 4. Substitui múltiplos hífens seguidos por um só (ex: " - " vira "---" que vira "-")
							.replace(/-+/g, '-')
							// 5. Garante que não fique um hífen grudado no ponto da extensão (ex: arquivo-.pdf -> arquivo.pdf)
							.replace(/-\./g, '.');

						console.log('Decoded filename:', filename);
					}
				}
			} catch (e) {
				// ignore
			}

			// Fallback: se a API não enviar nome no header, aproveitamos a sua lógica de nome seguro atual
			if (filename === 'download.pdf' && isViewerItem.name_content) {
				const Const_fileNameBase = isViewerItem.name_content
					.trim()
					.toLowerCase()
					.replace(/[^a-z0-9]+/g, "-")
					.replace(/^-+|-+$/g, "")
				const Const_fileNameSafe = Const_fileNameBase || `conteudo-${isViewerItem.content_uuid.slice(0, 8)}`
				// Extensao do arquivo que a API mandou (pdf, ou xlsx/docx... quando o conteudo e so para baixar)
				const Const_extensionMatch = (res.headers.get('content-disposition') || '').match(/\.([a-zA-Z0-9]{1,8})"?\s*$/)
				filename = `${Const_fileNameSafe}.${Const_extensionMatch ? Const_extensionMatch[1].toLowerCase() : 'pdf'}`
			}

			// Arquivo só para baixar (planilha, Word...): nome exatamente como o admin postou
			if (!(res.headers.get('content-type') || '').includes('application/pdf')) {
				const Const_originalNameMatch = (res.headers.get('content-disposition') || '').match(/filename\*=UTF-8''([^;]+)/i)
				if (Const_originalNameMatch && Const_originalNameMatch[1]) {
					try {
						filename = decodeURIComponent(Const_originalNameMatch[1])
					} catch {}
				}
			}

			// Criação do Blob e download virtual (Cópia exata da lógica antiga)
			// PDF ou o arquivo como foi postado (planilha, Word...): o tipo e a extensao vem da API
			const blob = new Blob([buffer], { type: res.headers.get('content-type') || 'application/octet-stream' })
			const link = document?.createElement('a')
			const objectUrl = URL.createObjectURL(blob)
			link.href = objectUrl
			link.download = filename
			document?.body.appendChild(link)
			link.click()
			link.remove()
			
			// Small delay to ensure browser begins the download before revoking
			setTimeout(() => URL.revokeObjectURL(objectUrl), 10000)

		} catch (err) {
			console.error('Erro ao baixar PDF:', err)
			// você pode mostrar um toast/alerta aqui se quiser
		} finally {
			// Remove o loading respeitando o delay que você já usava no novo ambiente
			window.setTimeout(() => setViewerDownloadLoading(false), 250)
		}
	}, [isViewerDownloadLoading, isViewerItem])

	const Function_handleContinueFromCollege = useCallback(async () => {
		if (!isSelectedCollegeUuid || isSelectionStepLoading) {
			return
		}

		setSelectionModalError("")
		const Const_isCourseLoadedFromSelectedCollege = (
			isCourseArrayCollegeUuid === isSelectedCollegeUuid &&
			isCourseArray.length > 0
		)

		if (!Const_isCourseLoadedFromSelectedCollege) {
			try {
				setSelectionStepLoading(true)
				const Const_preferredCourse = (
					isShouldPreselectBySession && isSession?.student.college_uuid_student === isSelectedCollegeUuid
						? (isSession?.student.course_uuid_student || "")
						: ""
				)
				await Function_loadCourseArrayByCollege(isSelectedCollegeUuid, Const_preferredCourse)
			}
			catch {
				setSelectionModalError("Não foi possível carregar os cursos dessa faculdade.")
				return
			}
			finally {
				setSelectionStepLoading(false)
			}
		}
		else if (isShouldPreselectBySession && !isSelectedCourseUuid) {
			const Const_preferredCourse = (
				isSession?.student.college_uuid_student === isSelectedCollegeUuid
					? (isSession?.student.course_uuid_student || "")
					: ""
			)
			if (Const_preferredCourse && isCourseArray.some((Parameter_single) => Parameter_single.course_uuid === Const_preferredCourse)) {
				setSelectedCourseUuid(Const_preferredCourse)
			}
		}

		setConfirmArmedUuid("")
		setSelectionModalStep("course")
	}, [
		isSelectedCollegeUuid,
		isSelectionStepLoading,
		isCourseArrayCollegeUuid,
		isCourseArray,
		isSelectedCourseUuid,
		isSession,
		isShouldPreselectBySession,
		Function_loadCourseArrayByCollege
	])

	const Function_handleFinalizeSelection = useCallback(async () => {
		if (!isSession || !isSelectedCollegeUuid || !isSelectedCourseUuid || isSelectionStepLoading) {
			return
		}

		try {
			setSelectionStepLoading(true)
			setSelectionModalError("")
			const Const_response = await fetch(`${process.env.NEXT_PUBLIC_Env_urlApiBackend}/patch/student/confirma-faculdade-e-curso`, {
				method: "PATCH",
				headers: { "content-type": "application/json; charset=utf-8" },
				credentials: "include",
				body: JSON.stringify({
					college_uuid_student: isSelectedCollegeUuid,
					course_uuid_student: isSelectedCourseUuid
				})
			})
			if (!Const_response.ok) {
				throw new Error("Falha ao confirmar faculdade e curso")
			}

			const Const_newSession: Type_panelSession = {
				...isSession,
				student: {
					...isSession.student,
					college_uuid_student: isSelectedCollegeUuid,
					course_uuid_student: isSelectedCourseUuid,
					is_suggested_information_student: 0
				},
				collegeArray: isCollegeArray,
				courseArray: isCourseArray
			}
			setSession(Const_newSession)
			Function_saveSessionOnStorage(Const_newSession)
			setSelectionModalOpen(false)
			setSelectionModalStep("college")
			setConfirmArmedUuid("")
		}
		catch {
			setSelectionModalError("Não foi possível salvar a faculdade e o curso.")
		}
		finally {
			setSelectionStepLoading(false)
		}
	}, [isSession, isSelectedCollegeUuid, isSelectedCourseUuid, isSelectionStepLoading, isCollegeArray, isCourseArray, setSession])

	// Primeiro clique seleciona o item; um segundo clique no mesmo item equivale a apertar Continuar/Finalizar.
	const Function_handleCollegeItemClick = useCallback((Parameter_collegeUuid: string) => {
		if (isSelectionStepLoading) {
			return
		}

		if (isConfirmArmedUuid === Parameter_collegeUuid && isSelectedCollegeUuid === Parameter_collegeUuid) {
			Function_handleContinueFromCollege().catch(() => {
				setSelectionModalError("Não foi possível continuar.")
			})
			return
		}

		if (isSelectedCollegeUuid !== Parameter_collegeUuid) {
			setSelectedCourseUuid("")
		}
		setSelectedCollegeUuid(Parameter_collegeUuid)
		setConfirmArmedUuid(Parameter_collegeUuid)
	}, [isSelectionStepLoading, isConfirmArmedUuid, isSelectedCollegeUuid, Function_handleContinueFromCollege])

	const Function_handleCourseItemClick = useCallback((Parameter_courseUuid: string) => {
		if (isSelectionStepLoading) {
			return
		}

		if (isConfirmArmedUuid === Parameter_courseUuid && isSelectedCourseUuid === Parameter_courseUuid) {
			Function_handleFinalizeSelection().catch(() => {
				setSelectionModalError("Não foi possível finalizar.")
			})
			return
		}

		setSelectedCourseUuid(Parameter_courseUuid)
		setConfirmArmedUuid(Parameter_courseUuid)
	}, [isSelectionStepLoading, isConfirmArmedUuid, isSelectedCourseUuid, Function_handleFinalizeSelection])

	useEffect(() => {
		if (!isSession) {
			return
		}

		let Const_isMounted = true

		const Function_initialize = async () => {
			try {
				const Const_collegeSource = (
					isSession.collegeArray.length > 0
						? isSession.collegeArray
						: await Function_fetchCollegeArray()
				)
				if (!Const_isMounted) {
					return
				}

				setCollegeArray(Const_collegeSource)

				const Const_collegeUuidSession = isSession.student.college_uuid_student || ""
				const Const_courseUuidSession = isSession.student.course_uuid_student || ""

				setSelectedCollegeUuid(isShouldPreselectBySession ? Const_collegeUuidSession : "")
				setSelectedCourseUuid(isShouldPreselectBySession ? Const_courseUuidSession : "")

				let Let_isCourseArrayReady = false

				if (Const_collegeUuidSession && isSession.courseArray.length > 0) {
					setCourseArray(isSession.courseArray)
					setCourseArrayCollegeUuid(Const_collegeUuidSession)
					Let_isCourseArrayReady = true
				}
				else if (Const_collegeUuidSession) {
					try {
						const Const_courseArrayLoaded = await Function_loadCourseArrayByCollege(
							Const_collegeUuidSession,
							isShouldPreselectBySession ? Const_courseUuidSession : ""
						)
						Let_isCourseArrayReady = Const_courseArrayLoaded.length > 0
					}
					catch {
						setCourseArray([])
						setCourseArrayCollegeUuid("")
					}
				}
				else {
					setCourseArray([])
					setCourseArrayCollegeUuid("")
				}

				if (isNeedSuggestionFlow) {
					Function_openSelectionModal("mandatory", Let_isCourseArrayReady)
				}
			}
			catch {
				setViewerError("Não foi possível carregar os dados iniciais da biblioteca.")
			}
			finally {
				if (Const_isMounted) {
					setPageLoading(false)
				}
			}
		}

		Function_initialize()

		return () => {
			Const_isMounted = false
		}
	}, [
		isSession,
		isNeedSuggestionFlow,
		isShouldPreselectBySession,
		Function_fetchCollegeArray,
		Function_loadCourseArrayByCollege,
		Function_openSelectionModal
	])

	useEffect(() => {
		return () => {
			Function_clearViewerFileUrl()
		}
	}, [Function_clearViewerFileUrl])

	useEffect(() => {
		if (!isSession) {
			return
		}

		const Function_refreshOnFocus = () => {
			Function_refreshCatalogSilently().catch(() => undefined)
			if (!isNeedSuggestionFlow) {
				Function_refreshLibrarySilently().catch(() => undefined)
			}
		}

		const Function_refreshOnVisible = () => {
			if (document.visibilityState === "visible") {
				Function_refreshCatalogSilently().catch(() => undefined)
				if (!isNeedSuggestionFlow) {
					Function_refreshLibrarySilently().catch(() => undefined)
				}
			}
		}

		Function_refreshCatalogSilently().catch(() => undefined)
		if (!isNeedSuggestionFlow) {
			Function_refreshLibrarySilently().catch(() => undefined)
		}

		const Const_intervalId = setInterval(() => {
			Function_refreshCatalogSilently().catch(() => undefined)
			if (!isNeedSuggestionFlow) {
				Function_refreshLibrarySilently().catch(() => undefined)
			}
		}, 30000)

		window.addEventListener("focus", Function_refreshOnFocus)
		document.addEventListener("visibilitychange", Function_refreshOnVisible)

		return () => {
			clearInterval(Const_intervalId)
			window.removeEventListener("focus", Function_refreshOnFocus)
			document.removeEventListener("visibilitychange", Function_refreshOnVisible)
		}
	}, [isSession, isNeedSuggestionFlow, Function_refreshCatalogSilently, Function_refreshLibrarySilently])

	if (!isSession) {
		return (
			<div className="flex flex-col items-center justify-center min-h-[70vh] gap-4">
				<Spinner size="lg" />
				<span className="text-default-500">Validando sessao...</span>
			</div>
		)
	}

	if (isPageLoading) {
		return (
			<div className="flex flex-col items-center justify-center min-h-[70vh] gap-4">
				<Spinner size="lg" />
				<span className="text-default-500">Carregando biblioteca...</span>
			</div>
		)
	}

	const Function_renderLibraryContentCard = (Let_contentSingle: Type_libraryDisplayContent): JSX.Element => {
		const Const_nowMs = Date.now()
		const Const_availabilityLabel = Function_getAvailabilityLabel(Let_contentSingle, Const_nowMs)
		const Const_canOpenFull = Let_contentSingle.is_acquired_content && Let_contentSingle.has_full_file
		const Const_canOpenPreview = !Let_contentSingle.is_acquired_content && Let_contentSingle.has_preview_file
		const Const_isUnavailable = !Const_canOpenPreview && !Const_canOpenFull
		const Const_isNonAcquiredAvailable = !Let_contentSingle.is_acquired_content && Const_canOpenPreview
		const Const_canOpenViewer = !!Let_contentSingle.raw_content && (Const_canOpenFull || Const_canOpenPreview)
		const Const_isFreeContent = Function_isFreeContent(Let_contentSingle)
		const Const_isLoadingThisContent = isViewerLoading && isViewerItem?.content_uuid === Let_contentSingle.content_uuid
		const Const_isGhostSyncing = isSyncActive && Function_isGhostContent(Let_contentSingle)

		const Function_handleOpenViewer = (): void => {
			if (!Const_canOpenViewer || !Let_contentSingle.raw_content || Const_isLoadingThisContent) {
				return
			}

			Function_openViewer(Let_contentSingle.raw_content).catch(() => {
				setViewerError("Não foi possível abrir o conteúdo agora.")
			})
		}

		const Const_libraryCardElement = (
			<div
				key={Let_contentSingle.content_uuid}
				className={`rounded-md border pt-2.5 pb-4 px-2.5 transition-colors ${
					Const_isGhostSyncing
						? "border-new-primary-300 bg-new-primary-50/40 animate-pulse"
						: Const_canOpenViewer
							? `cursor-pointer border-default-400 ${isPressedLibraryCardUuid === Let_contentSingle.content_uuid ? "bg-default-300 border-default-500" : "bg-default-100/50"}`
							: "border-default-400 bg-default-100/50"
				}`}
				role={Const_canOpenViewer ? "button" : undefined}
				tabIndex={Const_canOpenViewer ? 0 : -1}
				onPointerDown={(Parameter_event) => {
					if (!Const_canOpenViewer) {
						return
					}

					const Const_target = Parameter_event.target as HTMLElement | null
					if (Const_target?.closest("button")) {
						return
					}

					setPressedLibraryCardUuid(Let_contentSingle.content_uuid)
				}}
				onPointerUp={() => setPressedLibraryCardUuid("")}
				onPointerCancel={() => setPressedLibraryCardUuid("")}
				onPointerLeave={() => setPressedLibraryCardUuid("")}
				onClick={Const_canOpenViewer ? Function_handleOpenViewer : undefined}
				onKeyDown={(Parameter_event) => {
					if (!Const_canOpenViewer) {
						return
					}

					if (Parameter_event.key === "Enter" || Parameter_event.key === " ") {
						Parameter_event.preventDefault()
						Function_handleOpenViewer()
					}
				}}
			>
				<div className="flex items-start gap-2">
					{/* <FileText size={20} className="mt-[1px] text-default-600" /> */}
					<div className="text-base font-semibold text-default-900 leading-[1.15rem]">{Let_contentSingle.name_content}</div>
				</div>
				<div className="text-sm text-default-600 mt-[3px]">
					Compartilhado por {Function_getStudentAlias(Let_contentSingle.owner_student_uuid)}
				</div>

				{/* <div className="mt-2 flex flex-wrap items-center gap-2">
					<span className={`inline-flex min-h-8 items-center rounded-full px-3 text-sm font-medium ${
						Let_contentSingle.verified_content === 1
							? "bg-success-100 text-success-700"
							: "bg-danger-100 text-danger-700"
					}`}>
						{Let_contentSingle.verified_content === 1
							? "Verificado"
							: "Não verificado"}
					</span>

					{Const_isUnavailable ? (
						<span className="inline-flex min-h-8 items-center rounded-full bg-warning-100 px-3 text-sm font-medium text-warning-700">
							{Const_availabilityLabel}
						</span>
					) : null}
				</div> */}

				<div className="mt-3 flex flex-wrap items-center gap-2">
					{Const_isGhostSyncing ? (
						<></>
					) : Const_isUnavailable ? (
						<span className="inline-flex min-h-8 items-center rounded-full bg-warning-100 px-3 text-sm font-medium text-warning-700">
							{Const_availabilityLabel}
						</span>
					) : null}

					{Const_isUnavailable && Let_contentSingle.old_price_content &&
					Let_contentSingle.old_price_content !== Let_contentSingle.current_price_content ? (
						<span className="inline-flex min-h-8 items-center rounded-full bg-new-tertiary-100 px-3 text-sm font-semibold text-new-tertiary-700 line-through">
							{Function_formatCurrencyBRL(Let_contentSingle.old_price_content)}
						</span>
					) : null}

					{Const_isUnavailable && typeof Let_contentSingle.current_price_content === "number" ? (
						<span className="inline-flex min-h-8 items-center rounded-full bg-new-secondary-100 px-3 text-sm font-semibold text-new-secondary-700">
							{Function_formatCurrencyBRL(Let_contentSingle.current_price_content)}
						</span>
					) : null}
				</div>

				{Const_canOpenFull && Const_isFreeContent ? (
					<div className="mt-[0px] mb-[-10px] flex flex-wrap gap-2 items-baseline">
						<span className="text-xl font-bold leading-none text-new-secondary">
							R$ 0,00
						</span>
					</div>
				) : null}

				{Const_isNonAcquiredAvailable ? (
					<div className="mt-3.5 flex flex-wrap gap-2 items-baseline">
						{typeof Let_contentSingle.old_price_content === "number" &&
						Let_contentSingle.old_price_content > 0 &&
						Let_contentSingle.old_price_content !== Let_contentSingle.current_price_content ? (
							<span className="text-sm font-medium text-new-tertiary line-through">
								{Function_formatCurrencyBRL(Let_contentSingle.old_price_content as number)}
							</span>
						) : null}
						<span className="text-xl font-bold leading-none text-new-secondary">
							{Function_formatCurrencyBRL(Let_contentSingle.current_price_content)}
						</span>
					</div>
				) : null}

				<div className={`flex flex-wrap gap-2` + (!Const_canOpenPreview && !Const_canOpenFull ? " mt-4" : " mt-6")}>
					{Const_canOpenPreview ? (
						<>
							<Button
								size="md"
								variant="solid"
								className="px-4 text-sm font-semibold bg-new-primary text-white active:bg-new-primary-700"
								startContent={<Eye size={18} />}
								isDisabled={Const_isLoadingThisContent}
								onClick={(Parameter_event) => {
									Parameter_event.stopPropagation()
									Function_handleOpenViewer()
								}}
							>
								Ver Prévia
							</Button>
							<Button
								size="md"
								variant="solid"
								className="px-4 text-sm font-semibold bg-new-tertiary text-white active:bg-new-tertiary-700"
								startContent={<ShoppingCart size={18} />}
								isLoading={isCartActionLoadingUuid === Let_contentSingle.content_uuid}
								isDisabled={!!isCartActionLoadingUuid || !!isNavigationLoadingTarget}
								onClick={(Parameter_event) => {
									Parameter_event.stopPropagation()
									if (!Let_contentSingle.raw_content) {
										return
									}

									Function_addContentToCartAndGo(Let_contentSingle.raw_content).catch(() => {
										setViewerError("Não foi possível adicionar esse conteúdo no carrinho agora.")
									})
								}}
							>
								Adicionar
							</Button>
							{isLibraryCredit >= 1 ? (
								<Button
									size="md"
									variant="solid"
									className="px-4 text-sm font-semibold bg-new-quaternary text-white active:bg-new-quaternary-700"
									startContent={<Ticket size={18} />}
									isDisabled={!!isCartActionLoadingUuid || !!isNavigationLoadingTarget}
									onClick={(Parameter_event) => {
										// O card inteiro e clicavel, sem isso o viewer abriria por baixo do modal.
										Parameter_event.stopPropagation()
										Function_openCreditModal(Let_contentSingle.raw_content)
									}}
								>
									Usar crédito
								</Button>
							) : null}
						</>
					) : Const_canOpenFull ? (
						<Button
							size="md"
							variant="solid"
							className="min-h-11 px-4 text-base font-semibold bg-new-secondary text-white active:bg-new-secondary-700"
							startContent={<Eye size={18} />}
							isDisabled={Const_isLoadingThisContent}
							onClick={(Parameter_event) => {
								Parameter_event.stopPropagation()
								Function_handleOpenViewer()
							}}
						>
							Ver completo
						</Button>
					) : (
						<Button
							size="md"
							color="default"
							variant="solid"
							className={`min-h-11 px-4 text-base font-semibold ${
								Const_isGhostSyncing
									? "bg-new-primary-100 text-new-primary-700"
									: "bg-default-300 text-default-800 active:bg-default-500"
							}`}
							startContent={Const_isGhostSyncing ? <Spinner size="sm" color="current" className="scale-75" /> : <Clock3 size={18} />}
							isDisabled
						>
							{Const_isGhostSyncing ? "Sincronizando…" : "Disponível em breve"}
						</Button>
					)}
				</div>
			</div>
		)

		// O aluno normal continua recebendo exatamente o mesmo elemento de antes.
		if (!isAllContentUnlocked) {
			return Const_libraryCardElement
		}

		return (
			<div key={`support-${Let_contentSingle.content_uuid}`} className="flex flex-col gap-1">
				<div className="select-text break-all px-1 font-mono text-[11px] leading-tight text-default-500">
					<div>{Let_contentSingle.content_uuid}</div>
					<div>{Function_getContentUpdateSupportLabel(Let_contentSingle.content_update)}</div>
				</div>
				{Const_libraryCardElement}
			</div>
		)
	}

	return (
		<>
			<div className="w-full max-w-[980px] mx-auto pb-10 pt-3">
				<div className="mb-[18px] flex flex-row gap-2 md:flex-row md:justify-end">
					<Button
						color={"new-primary" as unknown as "default"}
						variant="bordered"
						className="w-full max-w-[420px] md:w-auto font-semibold border-new-primary text-new-primary active:bg-new-primary active:text-white"
						startContent={<FilePlus2 size={18} />}
						isLoading={isNavigationLoadingTarget === "postar"}
						isDisabled={!!isNavigationLoadingTarget}
						onClick={() => Function_navigateWithFeedback("/postar", "postar")}
					>
						Postar
					</Button>
					<Button
						color={"new-secondary" as unknown as "default"}
						variant="bordered"
						className="w-full max-w-[420px] md:w-auto font-semibold border-new-secondary text-new-secondary active:bg-new-secondary active:text-white"
						startContent={<GraduationCap size={18} />}
						isDisabled={!!isNavigationLoadingTarget}
						onClick={() => Function_openSelectionModal("manual")}
					>
						Curso
					</Button>
					<Button
						color={"new-tertiary" as unknown as "default"}
						variant="bordered"
						className="w-full max-w-[420px] md:w-auto font-semibold border-new-tertiary text-new-tertiary active:bg-new-tertiary active:text-white"
						startContent={<ShoppingCart size={18} />}
						isLoading={isNavigationLoadingTarget === "carrinho"}
						isDisabled={!!isNavigationLoadingTarget}
						onClick={() => Function_navigateWithFeedback("/carrinho", "carrinho")}
					>
						Carrinho
					</Button>
				</div>

				{/* Quem nao tem credito (o padrao de todo aluno) nao ve nada aqui: a pagina fica igual. */}
				{isLibraryCredit >= 1 ? (
					<div className="mb-[18px] overflow-hidden rounded-2xl border border-new-quaternary-700 bg-new-quaternary p-4 shadow-sm">
						<div className="flex items-center gap-3">
							<div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-white/20 text-white">
								<Ticket size={20} />
							</div>
							<div className="min-w-0 flex-1">
								<div className="text-[15px] font-semibold leading-tight text-white">
									{isLibraryCredit === 1
										? "Você tem 1 crédito"
										: `Você tem ${isLibraryCredit} créditos`}
								</div>
								<div className="mt-0.5 text-xs text-white/80">
									{isLibraryCredit === 1
										? "Use para desbloquear 1 conteúdo, sem pagar nada."
										: "Use para desbloquear os conteúdos que quiser, sem pagar nada."}
								</div>
							</div>
						</div>
					</div>
				) : null}

				<div className="mb-5 flex gap-x-3 gap-y-0 flex-wrap">
					<div className="flex items-center gap-2">
						<LibraryBig size={20} className="text-default-600" />
						<h1 className="text-2xl font-semibold">Biblioteca</h1>
					</div>
					<div className="text-sm text-default-600 space-y-0.5 mb-0.5 flex items-end">
						<div className="font-medium">
							{/* {isLibrarySummaryCollegeName} -  */}{isLibrarySummaryCourseName}
						</div>
						{/* <div>
							{isLibraryContentDisplayArray.length} conteúdos encontrados
						</div> */}
					</div>
				</div>

				{isSyncActive ? (
					<div className="mb-5 overflow-hidden rounded-2xl border border-new-primary-200 bg-gradient-to-br from-new-primary-50/80 to-new-primary-100/60 p-4 shadow-sm">
						<div className="flex items-center gap-3">
							<div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-white/80 text-new-primary shadow-sm">
								{isSyncProgress >= 100 ? (
									<Check size={20} className="text-new-secondary" />
								) : (
									<RefreshCw size={20} className="animate-spin [animation-duration:1.6s]" />
								)}
							</div>
							<div className="min-w-0 flex-1">
								<div className="text-[15px] font-semibold leading-tight text-default-900">
									{isSyncProgress >= 100 ? "Biblioteca sincronizada!" : "Sincronizando sua biblioteca…"}
								</div>
								<div className="mt-0.5 text-xs text-default-500">
									{isSyncProgress >= 100
										? "Tudo pronto."
										: "Buscando os conteúdos mais recentes."}
								</div>
							</div>
							{/* Conteudo pintado por Function_paintSync a cada frame. O valor abaixo e
							    so o estado inicial e o que um re-render eventual deve reescrever, por
							    isso le do ref (sempre atual) e nao do state (que so muda no fim). */}
							<div
								ref={syncLabelRef}
								className="shrink-0 text-sm font-bold tabular-nums text-new-primary"
							>
								{Math.round(syncProgressRef.current)}%
							</div>
						</div>

						<div className="mt-3 h-2.5 w-full overflow-hidden rounded-full bg-default-200/80">
							<div
								ref={syncBarRef}
								className="h-full w-full origin-left rounded-full bg-gradient-to-r from-new-primary-700 via-new-primary to-new-primary-400 will-change-transform"
								style={{
									transform: `scaleX(${Math.min(Math.max(syncProgressRef.current, 0), 100) / 100})`,
								}}
							/>
						</div>
					</div>
				) : null}

				{isViewerError ? (
					<div className="mb-4 rounded-xl border border-danger-200 bg-danger-50 p-3 text-sm text-danger-700">
						{isViewerError}
					</div>
				) : null}

				{isAllContentUnlocked ? (
					<div className="mb-4 rounded-xl border border-warning-200 bg-warning-50 p-3 text-sm text-warning-700">
						<div>✓ Todos os conteúdos desbloqueados</div>
						<div className="mt-1 select-text break-all font-mono text-[11px] text-warning-600">
							{isSession?.student?.student_uuid ?? ""}
						</div>
					</div>
				) : null}

				<div className="space-y-7">
					{isLibraryGroupedContent.featured.length <= 0 ? (
						<></>
					) : (
						<div className="px-1">
							<div className="relative flex items-center justify-center">
								<div className="h-px flex-1 bg-gradient-to-r from-transparent via-default-300 to-transparent" />
								<span className="mx-3 rounded-full border border-default-300 bg-default-50 px-3 py-1 text-[11px] font-semibold uppercase tracking-[0.14em] text-default-600">
									Conteúdos em destaque
								</span>
								<div className="h-px flex-1 bg-gradient-to-r from-transparent via-default-300 to-transparent" />
							</div>
						</div>
					)}

					{isLibraryGroupedContent.featured.length <= 0 ? (
						<></>
					) : (
						<section>
							{/* <div className="mb-3">
								<h2 className="inline-flex items-center gap-2 rounded-full bg-warning-100 px-3 py-1 text-base font-semibold text-warning-700">
									<span>Em destaque</span>
									<Trophy size={18} className="text-warning-700" />
								</h2>
							</div> */}
							{isLibraryGroupedContent.featured.length <= 0 ? (
								<div className="rounded-xl border border-default-200 bg-default-50 p-4 text-sm text-default-600">
									{"Sem conte\u00FAdo em destaque"}
								</div>
							) : (
								<div className="grid grid-cols-1 gap-5">
									{isLibraryGroupedContent.featured.map(Function_renderLibraryContentCard)}
								</div>
							)}
						</section>
					)}

					<div className="px-1">
						<div className="relative flex items-center justify-center">
							<div className="h-px flex-1 bg-gradient-to-r from-transparent via-default-300 to-transparent" />
							<span className="mx-3 rounded-full border border-default-300 bg-default-50 px-3 py-1 text-[11px] font-semibold uppercase tracking-[0.14em] text-default-600">
								{isLibraryGroupedContent.featured.length <= 0 ? (
									"Conteúdos disponíveis"
								) : (
									"Conteúdos antigos"
								)}
							</span>
							<div className="h-px flex-1 bg-gradient-to-r from-transparent via-default-300 to-transparent" />
						</div>
					</div>

					<section>
						{isLibraryGroupedContent.old.length <= 0 ? (
							<div className="rounded-xl border border-default-200 bg-default-50 p-4 text-sm text-default-600">
								{"Sem conte\u00FAdo antigo"}
							</div>
						) : (
							<>
								<div className="grid grid-cols-1 gap-5">
									{isLibraryOldVisibleContentArray.map(Function_renderLibraryContentCard)}
								</div>
								{isHasMoreOldContent ? (
									<div className="mt-4 flex justify-center">
										<Button
											variant="bordered"
											className="font-semibold border-default-400 text-default-800 active:bg-default-500 active:text-white"
											onClick={() => {
												setOldContentVisibleCount((Parameter_previous) => {
													const Const_next = Parameter_previous + Const_oldContentLoadMoreStep
													return Math.min(Const_next, isLibraryGroupedContent.old.length)
												})
											}}
										>
											Mostrar mais {/* {Math.min(Const_oldContentLoadMoreStep, isLibraryGroupedContent.old.length - isOldContentVisibleCount)} */}
										</Button>
									</div>
								) : null}
							</>
						)}
					</section>
				</div>

				{/*
					<div className="mb-6 flex flex-col">
						<h1 className="text-2xl font-semibold">Biblioteca</h1>
						<span className="text-sm text-default-500">
							{isLibraryContentArray.length} conteúdos encontrados
						</span>
					</div>

					{isViewerError ? (
						<div className="mb-4 rounded-xl border border-danger-200 bg-danger-50 p-3 text-sm text-danger-700">
							{isViewerError}
						</div>
					) : null}

					{isLibraryContentArray.length <= 0 ? (
						<div className="py-14 sm:py-16 flex flex-col items-center justify-center gap-3 text-center">
							<div className="h-12 w-12 rounded-full bg-default-100 text-default-500 flex items-center justify-center">
								<LibraryBig size={22} />
							</div>
							<p className="text-sm sm:text-base font-medium text-default-700">
								Nenhum conteúdo disponível no momento
							</p>
						</div>
					) : (
						<div className="grid grid-cols-1 md:grid-cols-2 gap-4">
							{isLibraryContentArray.map((Let_contentSingle) => (
								<Card
									key={Let_contentSingle.content_uuid}
									isPressable
									onPress={() => {
										Function_openViewer(Let_contentSingle).catch(() => {
											setViewerError("Não foi possível abrir o conteúdo agora.")
										})
									}}
									className="border border-default-200"
								>
									<CardHeader className="flex flex-col items-start gap-1 pb-1">
										<div className="text-lg font-semibold">{Let_contentSingle.name_content}</div>
										<div className="text-xs text-default-500">
											Atualizado em {new Date(Let_contentSingle.content_update).toLocaleString("pt-BR")}
										</div>
									</CardHeader>
									<CardBody className="pt-1">
										<div className="flex items-center justify-between">
											<span className="text-sm text-default-600">Preço</span>
											<span className="text-lg font-bold text-success">
												R$ {Let_contentSingle.current_price_content.toFixed(2).replace(".", ",")}
											</span>
										</div>
									</CardBody>
									<CardFooter className="pt-0 flex items-center justify-between">
										<span className={`text-xs font-semibold ${Let_contentSingle.isAcquiredContent ? "text-success" : "text-warning-700"}`}>
											{Let_contentSingle.isAcquiredContent ? "Conteúdo adquirido" : "Prévia disponível"}
										</span>
										<Button
											size="sm"
											color={Let_contentSingle.isAcquiredContent ? "success" : "secondary"}
											variant="bordered"
											className={Let_contentSingle.isAcquiredContent
												? "active:bg-success-500 active:text-white"
												: "active:bg-secondary-500 active:text-white"}
											startContent={<Eye size={14} />}
										>
											Ver conteúdo
										</Button>
									</CardFooter>
								</Card>
							))}
						</div>
					)}
				*/}
			</div>

			<Modal
				isOpen={isCreditModalOpen}
				hideCloseButton
				backdrop="blur"
				placement="center"
				size="sm"
				isDismissable={isCreditModalStep !== "loading"}
				isKeyboardDismissDisabled={isCreditModalStep === "loading"}
				onOpenChange={(Parameter_isOpen) => {
					if (!Parameter_isOpen) {
						Function_closeCreditModal()
					}
				}}
				classNames={{
					base: "m-4 max-w-[420px] rounded-2xl",
					body: "px-5 pt-5 pb-2",
					footer: "px-5 pt-2 pb-[max(1.25rem,env(safe-area-inset-bottom))]"
				}}
			>
				<ModalContent>
					{isCreditModalStep === "done" ? (
						<>
							<ModalBody>
								<div className="flex flex-col items-center text-center">
									<div className="animate-credit-pop flex h-16 w-16 items-center justify-center rounded-full bg-new-secondary-100 text-new-secondary">
										<Check size={34} strokeWidth={3} />
									</div>

									<div className="animate-credit-rise mt-4 text-xl font-bold leading-tight text-default-900">
										Conteúdo desbloqueado!
									</div>

									<div className="animate-credit-rise mt-3 w-full rounded-xl border border-default-200 bg-default-50 px-3 py-2.5 text-[15px] font-semibold text-default-800">
										{isCreditModalContent?.name_content}
									</div>

									<div className="animate-credit-rise mt-3 text-sm text-default-500">
										Agora é seu. Pode abrir quando quiser.
									</div>
								</div>
							</ModalBody>

							<ModalFooter>
								<Button
									size="lg"
									variant="solid"
									className="w-full text-base font-semibold bg-new-secondary text-white active:bg-new-secondary-700"
									onClick={Function_closeCreditModal}
								>
									OK
								</Button>
							</ModalFooter>
						</>
					) : (
						<>
							<ModalBody>
								<div className="flex flex-col items-center text-center">
									<div className="flex h-16 w-16 items-center justify-center rounded-full bg-new-quaternary-100 text-new-quaternary">
										<Ticket size={32} />
									</div>

									<div className="mt-4 text-xl font-bold leading-tight text-default-900">
										Usar 1 crédito?
									</div>

									<div className="mt-3 w-full rounded-xl border border-default-200 bg-default-50 px-3 py-2.5 text-[15px] font-semibold text-default-800">
										{isCreditModalContent?.name_content}
									</div>

									<div className="mt-3 text-sm text-default-500">
										{isLibraryCredit <= 1
											? "Depois você fica sem créditos."
											: isLibraryCredit === 2
												? "Depois você fica com 1 crédito."
												: `Depois você fica com ${isLibraryCredit - 1} créditos.`}
									</div>

									{isCreditModalError ? (
										<div className="mt-3 w-full rounded-xl border border-danger-200 bg-danger-50 p-3 text-sm text-danger-700">
											{isCreditModalError}
										</div>
									) : null}
								</div>
							</ModalBody>

							<ModalFooter className="flex flex-col-reverse gap-2 sm:flex-row">
								<Button
									size="lg"
									variant="light"
									className="w-full text-base font-semibold text-default-600 sm:w-auto sm:flex-1"
									isDisabled={isCreditModalStep === "loading"}
									onClick={Function_closeCreditModal}
								>
									Cancelar
								</Button>
								<Button
									size="lg"
									variant="solid"
									className="w-full text-base font-semibold bg-new-quaternary text-white active:bg-new-quaternary-700 sm:w-auto sm:flex-1"
									isLoading={isCreditModalStep === "loading"}
									onClick={() => {
										Function_confirmUseCredit().catch(() => undefined)
									}}
								>
									{isCreditModalStep === "loading" ? "Desbloqueando…" : "Sim, desbloquear"}
								</Button>
							</ModalFooter>
						</>
					)}
				</ModalContent>
			</Modal>

			<Modal
				isOpen={isSelectionModalOpen}
				hideCloseButton
				backdrop="blur"
				isDismissable={isSelectionModalMode === "manual"}
				isKeyboardDismissDisabled={isSelectionModalMode !== "manual"}
				onOpenChange={(Parameter_isOpen) => {
					if (!Parameter_isOpen) {
						Function_closeSelectionModal()
					}
				}}
				classNames={{
					base: "m-0 h-[100dvh] max-h-[100dvh] w-screen max-w-none rounded-none sm:m-4 sm:h-[min(92dvh,780px)] sm:max-h-[92dvh] sm:max-w-[920px] sm:rounded-2xl",
					header: "border-b border-default-200 px-4 sm:px-6 pt-[max(1rem,env(safe-area-inset-top))] pb-4",
					body: "p-0 overflow-hidden",
					footer: "border-t border-default-200 px-4 sm:px-6 pt-3 pb-[max(1rem,env(safe-area-inset-bottom))]"
				}}
			>
				<ModalContent>
					<ModalHeader className="flex items-start">
						<span className="text-[19px] sm:text-[20px] font-semibold tracking-tight">
							{isSelectionModalStep === "college"
								? "Selecione sua faculdade, e clique em Continuar"
								: "Selecione seu curso, e clique em Finalizar"}
						</span>
					</ModalHeader>

					<ModalBody>
						<div className="h-full min-h-0 flex flex-col">
							{isSelectionModalError ? (
								<div className="mx-4 sm:mx-6 mt-3 rounded-lg border border-danger-200 bg-danger-50 p-3 text-sm text-danger-700">
									{isSelectionModalError}
								</div>
							) : null}

							<div className="min-h-0 flex-1 overflow-y-auto px-4 sm:px-6 py-4">
								<div className="space-y-3">
									{isSelectionModalStep === "college" ? (
										isDisplayCollegeArray.length > 0 ? (
											isDisplayCollegeArray.map((Let_collegeSingle) => {
												const Const_isSelected = Let_collegeSingle.college_uuid === isSelectedCollegeUuid
												return (
													<button
														key={Let_collegeSingle.college_uuid}
														type="button"
														onClick={() => Function_handleCollegeItemClick(Let_collegeSingle.college_uuid)}
														className={`w-full text-left rounded-xl border px-4 py-3 transition-all duration-200 ${Const_isSelected
															? "border-primary bg-primary-50 shadow-[0_0_0_1px_hsl(var(--nextui-primary)/0.35)]"
															: "border-default-200 bg-white active:border-primary/60 active:bg-default-50"
															}`}
													>
														<div className="flex items-center justify-between gap-3">
															<div className="min-w-0 flex items-center gap-3">
																<div className="h-10 w-10 rounded-lg border border-default-200 bg-default-50 flex items-center justify-center overflow-hidden shrink-0">
																	{Function_renderInstitutionVisual(Let_collegeSingle.name_college, Let_collegeSingle.svg_college, "college")}
																</div>
																<div className="text-sm sm:text-base font-semibold text-default-800 truncate">
																	{Let_collegeSingle.name_college}
																</div>
															</div>
															<div className={`h-5 w-5 rounded-full border flex items-center justify-center ${Const_isSelected ? "bg-primary border-primary text-white" : "border-default-300 text-transparent"}`}>
																<Check size={14} />
															</div>
														</div>
													</button>
												)
											})
										) : (
											<div className="rounded-xl border border-default-200 p-4 text-sm text-default-500">
												Nenhuma faculdade encontrada.
											</div>
										)
									) : (
										isDisplayCourseArray.length > 0 ? (
											isDisplayCourseArray.map((Let_courseSingle) => {
												const Const_isSelected = Let_courseSingle.course_uuid === isSelectedCourseUuid
												return (
													<button
														key={Let_courseSingle.course_uuid}
														type="button"
														onClick={() => Function_handleCourseItemClick(Let_courseSingle.course_uuid)}
														className={`w-full text-left rounded-xl border px-4 py-3 transition-all duration-200 ${Const_isSelected
															? "border-primary bg-primary-50 shadow-[0_0_0_1px_hsl(var(--nextui-primary)/0.35)]"
															: "border-default-200 bg-white active:border-primary/60 active:bg-default-50"
															}`}
													>
														<div className="flex items-center justify-between gap-3">
															<div className="min-w-0 flex items-center gap-3">
																<div className="h-10 w-10 rounded-lg border border-default-200 bg-default-50 flex items-center justify-center overflow-hidden shrink-0">
																	{Function_renderInstitutionVisual(Let_courseSingle.name_course, Let_courseSingle.svg_course, "course")}
																</div>
																<div className="text-sm sm:text-base font-semibold text-default-800 truncate">
																	{Let_courseSingle.name_course}
																</div>
															</div>
															<div className={`h-5 w-5 rounded-full border flex items-center justify-center ${Const_isSelected ? "bg-primary border-primary text-white" : "border-default-300 text-transparent"}`}>
																<Check size={14} />
															</div>
														</div>
													</button>
												)
											})
										) : (
											<div className="rounded-xl border border-default-200 p-4 text-sm text-default-500">
												Nenhum curso encontrado para essa faculdade.
											</div>
										)
									)}
								</div>
							</div>
						</div>
					</ModalBody>

					<ModalFooter>
						<div className="w-full flex items-center justify-between gap-2">
							{isSelectionModalStep === "college" ? (
								isSelectionModalMode === "manual" ? (
									<Button
										variant="bordered"
										color="default"
										className="min-w-[124px] font-semibold border-default-400 bg-default-100 text-default-900 active:bg-default-500 active:text-white"
										startContent={<ArrowLeft size={16} />}
										onClick={Function_closeSelectionModal}
									>
										Voltar
									</Button>
								) : (
									<div />
								)
							) : (
								<Button
									variant="bordered"
									color="default"
									className="min-w-[124px] font-semibold border-default-400 bg-default-100 text-default-900 active:bg-default-500 active:text-white"
									startContent={<ArrowLeft size={16} />}
									onClick={() => {
										setConfirmArmedUuid("")
										setSelectionModalStep("college")
									}}
									isDisabled={isSelectionStepLoading}
								>
									Voltar
								</Button>
							)}

							{isSelectionModalStep === "college" ? (
								<Button
									color={isSelectedCollegeUuid ? "primary" : "default"}
									variant="solid"
									className={`min-w-[124px] font-semibold ${isSelectedCollegeUuid ? "active:bg-primary-700 active:text-white" : "active:bg-default-400 active:text-default-900"} ${!isSelectedCollegeUuid ? "bg-default-300 text-default-700" : ""}`}
									endContent={<ArrowRight size={16} />}
									onClick={() => {
										Function_handleContinueFromCollege().catch(() => {
											setSelectionModalError("Não foi possível continuar.")
										})
									}}
									isDisabled={!isSelectedCollegeUuid || isSelectionStepLoading}
									isLoading={isSelectionStepLoading}
								>
									Continuar
								</Button>
							) : (
								<Button
									color={isSelectedCourseUuid ? "primary" : "default"}
									variant="solid"
									className={`min-w-[124px] font-semibold ${isSelectedCourseUuid ? "active:bg-primary-700 active:text-white" : "active:bg-default-400 active:text-default-900"} ${!isSelectedCourseUuid ? "bg-default-300 text-default-700" : ""}`}
									endContent={<Check size={16} />}
									onClick={() => {
										Function_handleFinalizeSelection().catch(() => {
											setSelectionModalError("Não foi possível finalizar.")
										})
									}}
									isDisabled={!isSelectedCourseUuid || isSelectionStepLoading}
									isLoading={isSelectionStepLoading}
								>
									Finalizar
								</Button>
							)}
						</div>
					</ModalFooter>
				</ModalContent>
			</Modal>

			<Component_ContentViewerModalClient
				isOpen={isViewerModalOpen}
				onClose={Function_closeViewerModal}
				ownerAlias={Function_getStudentAlias(isViewerItem?.student_uuid_content || "")}
				isLoading={isViewerLoading}
				fileUrl={isViewerFileUrl}
				errorMessage={isViewerError}
				reportContentUuid={isViewerItem?.content_uuid || ""}
				topActions={isViewerItem?.isAcquiredContent ? (
					<Button
						onClick={Function_downloadViewerFile}
						isLoading={isViewerDownloadLoading}
						isDisabled={!isViewerFileUrl || isViewerLoading}
						variant="bordered"
						className="tracking-[0.5px] text-[16px] font-medium border-new-primary text-new-primary active:bg-new-primary active:text-white"
					>
						Baixar
					</Button>
				) : null}
				floatingAction={isViewerItem && !isViewerItem.isAcquiredContent && !isViewerLoading ? (
					<Button
						onClick={() => {
							Function_addContentToCartAndGo(isViewerItem).catch(() => {
								setViewerError("Não foi possível adicionar esse conteúdo no carrinho agora.")
							})
						}}
						isLoading={isCartActionLoadingUuid === isViewerItem.content_uuid}
						isDisabled={!!isCartActionLoadingUuid || !!isNavigationLoadingTarget}
						variant="solid"
						className="animate-bounce gap-0 fixed inset-x-0 mx-auto top-[80vh] z-50 w-[min(92vw,320px)] h-[82px] flex flex-col justify-center text-lg text-white font-bold bg-new-secondary-450 active:bg-new-secondary-600 !opacity-100"
					>
						<span className="order-1 tracking-[1px]">
							VER COMPLETO AGORA!
						</span>
						<div className="order-3 flex flex-row flex-nowrap items-baseline justify-center w-full gap-3">
							{typeof isViewerItem.old_price_content === "number" &&
							isViewerItem.old_price_content > 0 &&
							isViewerItem.old_price_content !== isViewerItem.current_price_content ? (
								<span className="text-danger mb-0.5 items-end font-medium text-base line-through">
									{Function_formatCurrencyBRL(isViewerItem.old_price_content)}
								</span>
							) : null}
							<div className="flex flex-row flex-nowrap items-baseline">
								<span className="text-white text-[22px]">
									{Function_formatCurrencyBRL(isViewerItem.current_price_content)}
								</span>
							</div>
						</div>
					</Button>
				) : null}
			/>
		</>
	)
}
