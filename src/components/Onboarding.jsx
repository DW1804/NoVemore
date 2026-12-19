import { useState } from 'react';
import DataService from '../services/DataService';

import { ArrowRight, CalendarDays, Check, Heart, Sparkles, User } from 'lucide-react';
import Brand from './Brand';
import { STATUSES } from '../lib/constants';
import { todayISO } from '../lib/milestones';

const inputBase =
  'w-full rounded-2xl border border-cream-200 bg-white/80 px-4 py-3 text-[15px] text-cocoa-800 placeholder:text-cocoa-300 outline-none transition focus:border-blush-300 focus:ring-4 focus:ring-blush-100';

export default function Onboarding({ onDone }) {
  const [name, setName] = useState('');
  const [status, setStatus] = useState('searching');
  const [partnerMode, setPartnerMode] = useState('create'); // 'create' | 'join'
  const [partnerName, setPartnerName] = useState('');
  const [startDate, setStartDate] = useState(todayISO());
  const [inviteCode, setInviteCode] = useState('');
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [touched, setTouched] = useState(false);

  const needsPartner = status === 'partner';
  const valid = name.trim().length > 0 && (!needsPartner || (partnerMode === 'create' ? (partnerName.trim().length > 0 && startDate) : inviteCode.trim().length === 6));

  const submit = async (event) => {
    event.preventDefault();
    setTouched(true);
    setErrorMsg('');
    if (!valid) return;

    setLoading(true);
    try {
      if (needsPartner && partnerMode === 'join') {
        const res = await DataService.joinCoupleByCode(inviteCode.trim());
        if (!res.ok) {
          setErrorMsg(res.message || 'Mã mời không hợp lệ.');
          setLoading(false);
          return;
        }
      } else if (needsPartner && partnerMode === 'create') {
        const res = await DataService.createPendingCouple(startDate);
        if (!res.ok) {
          setErrorMsg(res.message || 'Không thể tạo mã mời.');
          setLoading(false);
          return;
        }
      }

      onDone({
        name: name.trim(),
        status,
        partnerName: needsPartner && partnerMode === 'create' ? partnerName.trim() : '',
        startDate: needsPartner && partnerMode === 'create' ? startDate : '',
        onboarded: true,
      });
    } catch (err) {
      setErrorMsg(err.message || 'Có lỗi xảy ra.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="relative flex min-h-screen items-center justify-center overflow-hidden px-4 py-10">
      <div className="pointer-events-none absolute inset-0">
        <div className="absolute -left-16 top-10 h-72 w-72 rounded-full bg-blush-100 opacity-80 blur-3xl" />
        <div className="absolute -right-10 bottom-0 h-80 w-80 rounded-full bg-lilac-100 opacity-80 blur-3xl" />
        <div className="absolute left-1/2 top-1/3 h-64 w-64 rounded-full bg-cream-100 blur-3xl" />
      </div>

      <div className="relative w-full max-w-md animate-rise">
        <div className="mb-6 flex justify-center">
          <Brand />
        </div>

        <form
          onSubmit={submit}
          className="rounded-4xl border border-white/70 bg-white/85 p-6 shadow-soft backdrop-blur-xl sm:p-8"
        >
          <div className="mb-6 text-center">
            <span className="mb-3 inline-flex items-center gap-1.5 rounded-full bg-blush-50 px-3 py-1 text-[11px] font-semibold uppercase tracking-wide text-blush-500">
              <Sparkles className="h-3 w-3" /> Phase 1 · Bản dùng thử
            </span>
            <h1 className="font-display text-2xl font-bold text-cocoa-800">Chào bạn, mình là NoVemore</h1>
            <p className="mt-2 text-sm leading-relaxed text-cocoa-500">
              Một không gian nhỏ để hai người hiểu nhau hơn mỗi ngày. Bắt đầu bằng vài thông tin thật nhanh nhé.
            </p>
          </div>

          <label className="mb-1.5 flex items-center gap-1.5 text-xs font-semibold text-cocoa-500" htmlFor="name">
            <User className="h-3.5 w-3.5" /> Tên của bạn
          </label>
          <input
            id="name"
            className={inputBase}
            placeholder="Ví dụ: Linh"
            value={name}
            onChange={(event) => setName(event.target.value)}
            autoComplete="given-name"
          />
          {touched && !name.trim() && <p className="mt-1.5 text-xs text-blush-500">Bạn nhập tên để mình chào đúng nhé.</p>}

          <p className="mb-2 mt-6 flex items-center gap-1.5 text-xs font-semibold text-cocoa-500">
            <Heart className="h-3.5 w-3.5" /> Tình trạng mối quan hệ
          </p>
          <div className="grid grid-cols-2 gap-2.5">
            {STATUSES.map((item) => {
              const active = status === item.id;
              return (
                <button
                  type="button"
                  key={item.id}
                  onClick={() => setStatus(item.id)}
                  aria-pressed={active}
                  className={`relative rounded-2xl border px-3 py-3 text-left transition ${
                    active
                      ? 'border-blush-300 bg-blush-50 shadow-card'
                      : 'border-cream-200 bg-white/70 hover:border-blush-200 hover:bg-blush-50/40'
                  }`}
                >
                  <span className="text-base">{item.emoji}</span>
                  <span className="mt-1 block text-sm font-semibold text-cocoa-800">{item.label}</span>
                  <span className="mt-0.5 block text-[11px] leading-snug text-cocoa-400">{item.desc}</span>
                  {active && (
                    <span className="absolute right-2 top-2 grid h-4 w-4 place-items-center rounded-full bg-blush-400 text-white">
                      <Check className="h-3 w-3" strokeWidth={3} />
                    </span>
                  )}
                </button>
              );
            })}
          </div>

          <div
            className={`grid transition-all duration-500 ${
              needsPartner ? 'mt-5 grid-rows-[1fr] opacity-100' : 'grid-rows-[0fr] opacity-0'
            }`}
          >
            <div className="overflow-hidden">
              <div className="rounded-2xl border border-blush-100 bg-blush-50/60 p-4">
                <p className="mb-3 text-xs font-semibold text-cocoa-500">Ghép đôi không gian</p>
                <div className="grid grid-cols-2 gap-2 mb-4">
                  <button
                    type="button"
                    onClick={() => setPartnerMode('create')}
                    className={`rounded-xl border px-3 py-2 text-xs font-semibold transition ${
                      partnerMode === 'create'
                        ? 'border-blush-300 bg-white text-blush-600 shadow-card'
                        : 'border-cream-200 bg-white/50 text-cocoa-600 hover:border-blush-200'
                    }`}
                  >
                    ✨ Tạo không gian mới
                  </button>
                  <button
                    type="button"
                    onClick={() => setPartnerMode('join')}
                    className={`rounded-xl border px-3 py-2 text-xs font-semibold transition ${
                      partnerMode === 'join'
                        ? 'border-blush-300 bg-white text-blush-600 shadow-card'
                        : 'border-cream-200 bg-white/50 text-cocoa-600 hover:border-blush-200'
                    }`}
                  >
                    🔗 Nhập mã mời
                  </button>
                </div>

                {partnerMode === 'create' ? (
                  <>
                    <label className="mb-1.5 block text-xs font-medium text-cocoa-500" htmlFor="partner">
                      Tên người yêu
                    </label>
                    <input
                      id="partner"
                      className={inputBase}
                      placeholder="Ví dụ: Minh"
                      value={partnerName}
                      onChange={(event) => setPartnerName(event.target.value)}
                    />
                    {touched && needsPartner && !partnerName.trim() && (
                      <p className="mt-1.5 text-xs text-blush-500">Cần tên người ấy để đếm ngày yêu cùng nhau.</p>
                    )}

                    <label
                      className="mb-1.5 mt-3 flex items-center gap-1.5 text-xs font-medium text-cocoa-500"
                      htmlFor="start"
                    >
                      <CalendarDays className="h-3.5 w-3.5" /> Ngày bắt đầu yêu
                    </label>
                    <input
                      id="start"
                      type="date"
                      max={todayISO()}
                      className={inputBase}
                      value={startDate}
                      onChange={(event) => setStartDate(event.target.value)}
                    />
                  </>
                ) : (
                  <>
                    <label className="mb-1.5 block text-xs font-medium text-cocoa-500" htmlFor="inviteCode">
                      Mã mời 6 ký tự từ người ấy
                    </label>
                    <input
                      id="inviteCode"
                      className={`${inputBase} font-mono uppercase tracking-widest text-center text-lg`}
                      placeholder="ABC123"
                      maxLength={6}
                      value={inviteCode}
                      onChange={(event) => setInviteCode(event.target.value.toUpperCase())}
                    />
                    {touched && needsPartner && inviteCode.trim().length !== 6 && (
                      <p className="mt-1.5 text-xs text-blush-500">Vui lòng nhập đúng mã mời gồm 6 ký tự.</p>
                    )}
                  </>
                )}
              </div>
            </div>
          </div>

          {errorMsg && (
            <p className="mt-4 rounded-2xl bg-blush-50 px-4 py-3 text-xs leading-relaxed text-blush-600">
              {errorMsg}
            </p>
          )}

          <button
            type="submit"
            disabled={!valid || loading}
            className="mt-6 flex w-full items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-blush-400 to-blush-500 px-5 py-3.5 text-sm font-semibold text-white shadow-soft transition hover:brightness-105 active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-55"
          >
            {loading ? 'Đang xử lý…' : 'Bắt đầu hành trình'}
            <ArrowRight className="h-4 w-4" />
          </button>

          <p className="mt-3 text-center text-[11px] leading-relaxed text-cocoa-400">
            Dữ liệu chỉ được lưu trên thiết bị của bạn. Không cần tài khoản, không cần backend.
          </p>
        </form>
      </div>
    </div>
  );
}
