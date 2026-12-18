<script setup lang="ts">
import { ref } from "vue";
import { api } from "../rooms";
const p = defineProps<{
    roomId: number;
    type: "room" | "lesson" | "user";
    target?: number;
}>();
const expanded = ref(false);
const reason = ref("");
const category = ref("other");
const busy = ref(false);
const error = ref("");
const notice = ref("");
async function send() {
    if (busy.value) return;
    busy.value = true;
    error.value = "";
    try {
        await api("/reports/" + p.roomId, {
            type: p.type,
            target: p.target,
            reason: reason.value,
            category: category.value,
        });
        reason.value = "";
        expanded.value = false;
        notice.value = "استُلم البلاغ بسرية.";
    } catch (e) {
        error.value = (e as Error).message;
    } finally {
        busy.value = false;
    }
}
</script>
<template>
    <div class="general-report">
        <button type="button" @click="expanded = !expanded">
            {{ expanded ? "إلغاء" : "إبلاغ" }} عن
            {{
                type === "room"
                    ? "الغرفة"
                    : type === "lesson"
                      ? "الدرس"
                      : "المستخدم"
            }}
        </button>
        <p v-if="notice" role="status">{{ notice }}</p>
        <form v-if="expanded" @submit.prevent="send">
            <label
                >التصنيف<select v-model="category">
                    <option value="other">أخرى</option>
                    <option value="abuse">إساءة</option>
                    <option value="bullying">تنمر</option>
                    <option value="defamation">تشهير</option>
                    <option value="privacy">انتهاك الخصوصية</option>
                    <option value="inappropriate">محتوى غير مناسب</option>
                    <option value="spam">إزعاج</option>
                    <option value="impersonation">انتحال</option>
                    <option value="authority">إساءة الصلاحية</option>
                    <option value="offtopic">خارج التعلم</option>
                </select></label
            ><label
                >السبب<textarea
                    v-model.trim="reason"
                    minlength="3"
                    maxlength="1000"
                    required
                />
            </label>
            <p>تصل تفاصيل البلاغ للإدارة ولا تُكشف هويتك للطرف المبلّغ عنه.</p>
            <p v-if="error" role="alert">{{ error }}</p>
            <button class="primary" :disabled="busy">إرسال البلاغ</button>
        </form>
    </div>
</template>
<style scoped>
.general-report form {
    display: grid;
    gap: 8px;
    margin-block: 8px;
}
.general-report button {
    min-height: 44px;
}
</style>
