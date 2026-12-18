<script setup lang="ts">
import { computed, onMounted, ref } from "vue";
import { api, date } from "../rooms";

type Item = {
    id: number;
    sender: string;
    sender_id: number;
    body: string;
    created_at: string;
};
type Feed = {
    owner: boolean;
    writable: boolean;
    learner: number | null;
    learners: { id: number; name: string }[];
    items: Item[];
    before: number | null;
};
const props = defineProps<{
    roomId: number;
    channel: "messages" | "announcements";
    initialLearner?: number;
    uid: number;
}>();
const endpoint = "/communication/" + props.roomId;
const learner = ref<number | null>(props.initialLearner ?? null);
const feed = ref<Feed>();
const text = ref("");
const busy = ref(false);
const error = ref("");
const status = ref("");
const channelName = computed(() =>
    props.channel === "messages" ? "مراسلة الغرفة" : "إعلانات الغرفة",
);
const canWrite = computed(
    () =>
        feed.value?.writable &&
        (props.channel === "announcements"
            ? feed.value.owner
            : feed.value.learner !== null),
);
let pending: { key: string; text: string; learner: number | null } | undefined;

async function load(before?: number) {
    const params = new URLSearchParams({ channel: props.channel });
    if (learner.value) params.set("learner", String(learner.value));
    if (before) params.set("before", String(before));
    const data = await api<Feed>(endpoint + "?" + params.toString());
    if (before && feed.value) data.items = [...feed.value.items, ...data.items];
    learner.value = data.learner;
    feed.value = data;
}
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
    }
}
function selectThread() {
    text.value = "";
    status.value = "";
    pending = undefined;
    if (feed.value) {
        feed.value = { ...feed.value, learner: null, items: [], before: null };
    }
    void run(() => load());
}
function send() {
    if (!text.value.trim() || !canWrite.value) return;
    void run(async () => {
        if (pending?.text !== text.value || pending.learner !== learner.value) {
            pending = {
                key: crypto.randomUUID(),
                text: text.value,
                learner: learner.value,
            };
        }
        await api(endpoint, {
            channel: props.channel,
            learner: pending.learner,
            body: pending.text,
            request_id: pending.key,
        });
        text.value = "";
        pending = undefined;
        status.value =
            props.channel === "messages" ? "أُرسلت الرسالة." : "نُشر الإعلان.";
        await load();
    });
}
onMounted(() => run(() => load()));
</script>

<template>
    <section class="card room-communication">
        <h2>{{ channelName }}</h2>
        <p v-if="busy" role="status">جارٍ التحميل…</p>
        <p v-else-if="status" role="status">{{ status }}</p>
        <div v-if="error" role="alert">
            <p>{{ error }}</p>
            <button :disabled="busy" @click="run(() => load())">تحديث</button>
        </div>
        <button v-if="feed" :disabled="busy" @click="run(() => load())">
            {{ channel === "messages" ? "تحديث الرسائل" : "تحديث الإعلانات" }}
        </button>
        <template v-if="feed">
            <template v-if="channel === 'messages' && feed.owner">
                <label
                    >الطالب
                    <select
                        v-model="learner"
                        :disabled="busy"
                        @change="selectThread"
                    >
                        <option :value="null">اختر طالبًا</option>
                        <option
                            v-for="person in feed.learners"
                            :key="person.id"
                            :value="person.id"
                        >
                            {{ person.name }}
                        </option>
                    </select>
                </label>
                <p v-if="!feed.learners.length">
                    لا يوجد طلاب نشطون في هذه الغرفة.
                </p>
            </template>
            <p v-if="!feed.writable">الغرفة للقراءة حاليًا.</p>
            <form v-if="canWrite" @submit.prevent="send">
                <label
                    >{{ channel === "messages" ? "نص الرسالة" : "نص الإعلان" }}
                    <textarea
                        v-model.trim="text"
                        required
                        maxlength="3000"
                        rows="3"
                        :disabled="busy"
                    ></textarea>
                </label>
                <button class="primary" :disabled="busy || !text">
                    {{
                        channel === "messages" ? "إرسال الرسالة" : "نشر الإعلان"
                    }}
                </button>
            </form>
            <p
                v-if="
                    !busy &&
                    !feed.items.length &&
                    (channel === 'announcements' || feed.learner !== null)
                "
            >
                {{
                    channel === "messages"
                        ? "لا توجد رسائل في هذه المحادثة."
                        : "لا توجد إعلانات بعد."
                }}
            </p>
            <article
                v-for="item in feed.items"
                :key="item.id"
                class="communication-item"
            >
                <b>{{ item.sender_id === uid ? "أنت" : item.sender }}</b>
                <small>{{ date(item.created_at) }}</small>
                <p>{{ item.body }}</p>
            </article>
            <button
                v-if="feed.before"
                :disabled="busy"
                @click="run(() => load(feed?.before ?? undefined))"
            >
                تحميل الأقدم
            </button>
        </template>
    </section>
</template>

<style scoped>
.room-communication form {
    display: grid;
    gap: 12px;
}
.communication-item {
    display: grid;
    gap: 4px;
    padding-block: 12px;
    border-block-start: 1px solid #dce4ef;
}
.communication-item p {
    white-space: pre-wrap;
    overflow-wrap: anywhere;
}
</style>
