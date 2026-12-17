<?php

namespace App\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;

class ProposalInput extends FormRequest
{
    public function rules(): array
    {
        $submit = $this->boolean('submit');
        $rules = ['revision' => 'required|integer|min:0', 'data' => 'array', 'submit' => 'boolean', 'confirmed' => 'accepted_if:submit,true'];
        foreach (explode(' ', 'name subject category summary level audience goal prerequisites sources method assessment cadence conditions communication late completion delivery absence retry visibility') as $key) {
            $required = $submit && ! in_array($key, ['prerequisites', 'late', 'absence', 'retry', 'visibility', 'access', 'delivery', 'communication', 'assessment', 'audience']);
            $rules['data.'.$key] = ($required ? 'required' : 'nullable').'|string|max:'.(in_array($key, ['name', 'subject', 'category', 'level']) ? 90 : 1500);
        }
        foreach (['expected', 'capacity', 'lessons', 'frequency', 'hours'] as $key) {
            $rules['data.'.$key] = ($submit ? 'required' : 'nullable').'|integer|min:1|max:'.($key === 'hours' ? 168 : 10000);
        }
        $rules['data.schedule'] = 'required|in:open,timed';
        $rules['data.access'] = 'nullable|in:members,staff';
        $dated = $submit && $this->input('data.schedule') === 'timed';
        $rules['data.start'] = ($dated ? 'required' : 'nullable').'|date_format:Y-m-d';
        $rules['data.end'] = $rules['data.start'].($dated ? '|after_or_equal:data.start' : '');
        if ($submit) {
            $rules['confirmed'] = 'accepted';
            $rules['data.capacity'] .= '|gte:data.expected';
        }

        return $rules;
    }

    public function messages(): array
    {
        return ['data.capacity.gte' => 'السعة أقل من العدد المتوقع', 'data.end.after_or_equal' => 'تاريخ النهاية يسبق البداية', 'data.*.required' => 'أكمل الحقول المطلوبة', 'confirmed.accepted' => 'أكّد صحة البيانات'];
    }
}
