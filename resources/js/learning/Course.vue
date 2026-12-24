<script setup lang="ts">
import { computed, onMounted, ref } from "vue";
import {
    BookOpen,
    Check,
    Clock,
    List,
    Lock,
    Route as RouteIcon,
} from "@lucide/vue";
import { api } from "../rooms";
import Editor from "./Editor.vue";
import LessonReader from "./LessonReader.vue";
import RoomCommunication from "../communication/RoomCommunication.vue";
import GeneralReport from "../communication/GeneralReport.vue";
import ReviewQueue from "./ReviewQueue.vue";
import {
    nextLesson,
    type Lesson,
    type LessonCard,
    type LessonView,
    type Plan,
} from "./types";
import "./learning.css";
const props = defineProps<{
    roomId: number;
    owner: boolean;
    tasks: boolean;
    uid: number;
}>();
const endpoint = "/learning/" + props.roomId;
const plan = ref<Plan>();
const lesson = ref<LessonView>();
const preview = ref(false);
const discussion = ref(false);
const view = ref<"plan" | "editor" | "reader">("plan");
const unitId = ref(0);
const editLesson = ref<Lesson>();
const unitTitle = ref("");
const map = ref(true);
const error = ref("");
const busy = ref(false);
const units = computed(() => plan.value?.units ?? []);
const cards = computed(() => units.value.flatMap((unit) => unit.lessons));
const published = computed(() =>
    cards.value.filter(
        (lesson) => lesson.state !== "draft" && lesson.state !== "scheduled",
    ),
);
const complete = computed(
    () => published.value.filter((lesson) => lesson.state === "done").length,
);
const next = computed(() => nextLesson(units.value));
const labels = {
    done: "مكتمل",
    locked: "مقفل",
    draft: "مسودة",
    scheduled: "مجدول",
    available: "متاح",
};
const icons = {
    done: Check,
    locked: Lock,
    draft: BookOpen,
    scheduled: Clock,
    available: BookOpen,
};
const canEdit = computed(() => props.owner && plan.value?.editable);
// A lesson refresh requested while another operation runs is queued, not
// dropped: otherwise the reader keeps showing a response that predates the
// learner's submission.
let refreshQueued = false;
async function run(operation: () => Promise<void>) {
    if (busy.value) return;
    busy.value = true;
    error.value = "";
    try {
        await operation();
    } catch (problem) {
        error.value = (problem as Error).message;
    } finally {
        busy.value = false;
        if (refreshQueued) {
            refreshQueued = false;
            refreshLesson();
        }
    }
}
async function load() {
    plan.value = await api<Plan>(endpoint);
}
function open(item: LessonCard, asStudent = false) {
    void run(async () => {
        const result = await api<LessonView>(
            endpoint + "/lessons/" + item.id + (asStudent ? "?preview=1" : ""),
        );
        if (!props.owner && plan.value?.active) {
            await api(endpoint + "/lessons/" + item.id + "/progress", {});
            await load();
        }
        lesson.value = result;
        preview.value = asStudent;
        discussion.value = false;
        view.value = "reader";
    });
}
function edit(id: number, item?: LessonCard) {
    void run(async () => {
        unitId.value = id;
        editLesson.value = item
            ? (await api<LessonView>(endpoint + "/lessons/" + item.id)).lesson
            : undefined;
        view.value = "editor";
    });
}
function back() {
    view.value = "plan";
    void run(load);
}
function createUnit() {
    void run(async () => {
        await api(endpoint + "/units", { title: unitTitle.value });
        unitTitle.value = "";
        await load();
    });
}
function move(
    id: number,
    kind: "unit" | "lesson",
    direction: "earlier" | "later",
) {
    void run(async () => {
        await api(endpoint + "/move", { id, kind, direction });
        await load();
    });
}
function refreshLesson() {
    if (!lesson.value) return;
    if (busy.value) {
        refreshQueued = true;
        return;
    }
    void run(async () => {
        lesson.value = await api<LessonView>(
            endpoint + "/lessons/" + lesson.value!.lesson.id,
        );
        await load();
    });
}
onMounted(() => run(load));
</script>

<template>
    <div class="learning">
        <p v-if="busy" role="status">جارٍ التحميل…</p>
        <div v-if="error" class="card" role="alert">
            <p>{{ error }}</p>
            <button @click="run(load)">تحديث الخطة</button>
        </div>
        <ReviewQueue v-if="tasks && owner" :endpoint="endpoint" />
        <template v-else-if="plan">
            <Editor
                v-if="view === 'editor'"
                :endpoint="endpoint"
                :units="units"
                :unit-id="unitId"
                :lesson="editLesson"
                @saved="back"
                @cancel="back"
            />
            <template v-else-if="view === 'reader' && lesson">
                <div class="row">
                    <button @click="back">
                        العودة إلى {{ tasks ? "التطبيقات" : "الخطة" }}
                    </button>
                    <span v-if="preview">معاينة كطالب</span>
                </div>
                <p v-if="!owner && !plan.active">
                    الغرفة للقراءة حاليًا. ستتاح الأنشطة عند استئنافها.
                </p>
                <LessonReader
                    :key="lesson.lesson.id"
                    :endpoint="endpoint"
                    :view="lesson"
                    :interactive="!owner && plan.active"
                    @refreshed="refreshLesson"
                />
                <GeneralReport
                    v-if="!owner && !preview"
                    :room-id="roomId"
                    type="lesson"
                    :target="lesson.lesson.id"
                />
                <!-- The supervisor always opens lessons in preview; the discussion stays open to them. -->
                <button
                    v-if="
                        (!preview || owner) &&
                        !tasks &&
                        lesson.lesson.publish_at
                    "
                    :aria-expanded="discussion"
                    @click="discussion = !discussion"
                >
                    نقاش الدرس
                </button>
                <RoomCommunication
                    v-if="discussion"
                    :room-id="roomId"
                    :lesson="lesson.lesson.id"
                    :uid="uid"
                    channel="discussion"
                />
                <button
                    v-if="
                        !owner &&
                        lesson.progress?.completed_at &&
                        next &&
                        next.id !== lesson.lesson.id &&
                        !tasks
                    "
                    class="primary"
                    :disabled="busy"
                    @click="open(next)"
                >
                    الدرس التالي · {{ next.title }}
                </button>
            </template>
            <template v-else>
                <section class="card course-head">
                    <h2>{{ tasks ? "تطبيقات المادة" : "المسار التعليمي" }}</h2>
                    <p
                        v-if="!owner && !tasks && published.length"
                        role="status"
                    >
                        أكملت {{ complete }} من {{ published.length }} دروس
                    </p>
                    <strong
                        v-if="
                            !owner &&
                            !tasks &&
                            published.length &&
                            complete === published.length
                        "
                        class="lesson-done"
                        >✓ اكتملت المادة المنشورة</strong
                    >
                    <button
                        v-if="!owner && !tasks && next"
                        class="primary"
                        :disabled="busy"
                        @click="open(next)"
                    >
                        {{ next.opened_at ? "استئناف" : "ابدأ" }} ·
                        {{ next.title }}
                    </button>
                    <form v-if="canEdit" @submit.prevent="createUnit">
                        <label
                            >اسم الوحدة<input
                                v-model.trim="unitTitle"
                                required
                                maxlength="120"
                        /></label>
                        <button class="primary" :disabled="busy">
                            أضف وحدة
                        </button>
                    </form>
                    <div v-if="!tasks && units.length" class="row">
                        <button :aria-pressed="map" @click="map = true">
                            <RouteIcon /> الخريطة
                        </button>
                        <button :aria-pressed="!map" @click="map = false">
                            <List /> القائمة
                        </button>
                    </div>
                    <p v-if="!units.length">
                        {{
                            owner
                                ? "أضف أول وحدة لبدء تنظيم الدروس."
                                : "ستظهر الدروس عند نشرها."
                        }}
                    </p>
                    <p
                        v-else-if="
                            tasks && !cards.some((item) => item.has_task)
                        "
                    >
                        لا توجد تطبيقات منشورة حتى الآن.
                    </p>
                </section>
                <section
                    v-for="(unit, index) in units.filter(
                        (unit) =>
                            !tasks ||
                            unit.lessons.some((item) => item.has_task),
                    )"
                    :key="unit.id"
                    class="card course-unit"
                >
                    <div class="row">
                        <h3>{{ unit.title }}</h3>
                        <template v-if="canEdit">
                            <button
                                :disabled="busy || index === 0"
                                :aria-label="'تقديم الوحدة ' + unit.title"
                                @click="move(unit.id, 'unit', 'earlier')"
                            >
                                ↑
                            </button>
                            <button
                                :disabled="busy || index === units.length - 1"
                                :aria-label="'تأخير الوحدة ' + unit.title"
                                @click="move(unit.id, 'unit', 'later')"
                            >
                                ↓
                            </button>
                            <button :disabled="busy" @click="edit(unit.id)">
                                أضف درسًا
                            </button>
                        </template>
                    </div>
                    <ol :class="{ 'course-map': map && !tasks }">
                        <li
                            v-for="(item, position) in unit.lessons.filter(
                                (item) => !tasks || item.has_task,
                            )"
                            :key="item.id"
                        >
                            <span class="lesson-status"
                                ><component
                                    :is="icons[item.state]"
                                    aria-hidden="true"
                                />{{ labels[item.state] }}</span
                            >
                            <h4>{{ item.title }}</h4>
                            <small>{{ item.minutes }} دقيقة</small>
                            <p v-if="item.state === 'locked'">
                                أكمل
                                {{
                                    cards.find(
                                        (card) =>
                                            card.id === item.prerequisite_id,
                                    )?.title || "الدرس المطلوب"
                                }}
                                أولًا.
                            </p>
                            <p
                                v-if="
                                    item.state === 'scheduled' &&
                                    item.publish_at
                                "
                            >
                                {{
                                    new Date(item.publish_at).toLocaleString(
                                        "ar",
                                    )
                                }}
                            </p>
                            <div class="row">
                                <template v-if="canEdit">
                                    <button
                                        :disabled="busy"
                                        @click="edit(unit.id, item)"
                                    >
                                        تحرير الدرس
                                    </button>
                                    <button
                                        :disabled="busy"
                                        @click="open(item, true)"
                                    >
                                        معاينة كطالب
                                    </button>
                                    <button
                                        :disabled="busy || position === 0"
                                        :aria-label="
                                            'تقديم الدرس ' + item.title
                                        "
                                        @click="
                                            move(item.id, 'lesson', 'earlier')
                                        "
                                    >
                                        ↑
                                    </button>
                                    <button
                                        :disabled="
                                            busy ||
                                            position === unit.lessons.length - 1
                                        "
                                        :aria-label="
                                            'تأخير الدرس ' + item.title
                                        "
                                        @click="
                                            move(item.id, 'lesson', 'later')
                                        "
                                    >
                                        ↓
                                    </button>
                                </template>
                                <button
                                    v-else-if="owner || item.state !== 'locked'"
                                    :disabled="busy"
                                    @click="open(item, owner)"
                                >
                                    {{ tasks ? "عرض التطبيق" : "فتح الدرس" }}
                                </button>
                            </div>
                        </li>
                    </ol>
                </section>
            </template>
        </template>
    </div>
</template>
