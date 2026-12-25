function HeartIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="currentColor"
      aria-hidden="true"
      className="h-8 w-8"
    >
      <path d="M12 21.35l-1.45-1.32C5.4 15.36 2 12.28 2 8.5 2 5.42 4.42 3 7.5 3c1.74 0 3.41.81 4.5 2.09C13.09 3.81 14.76 3 16.5 3 19.58 3 22 5.42 22 8.5c0 3.78-3.4 6.86-8.55 11.54L12 21.35z" />
    </svg>
  );
}

/**
 * SSMS 마켓 운영 종료 안내 화면.
 * 기존 마켓 UI·로그인·주문·GAS API 호출은 모두 제거되었고, 안내 문구만 표시합니다.
 */
export function App() {
  return (
    <main className="flex min-h-dvh items-center justify-center bg-[#FAF7F2] px-5 py-10">
      <section
        aria-labelledby="service-closed-title"
        className="w-full max-w-md rounded-3xl border border-[#EDE6DB] bg-white p-8 text-center shadow-sm sm:p-10"
      >
        <div className="mx-auto mb-5 flex h-16 w-16 items-center justify-center rounded-2xl bg-[#FFF4F1] text-[#D96B4F]">
          <HeartIcon />
        </div>

        <p className="mb-4 inline-flex items-center rounded-full bg-[#FFF4F1] px-3 py-1 text-xs font-extrabold tracking-wide text-[#C0563B]">
          운영 종료 안내
        </p>

        <h1
          id="service-closed-title"
          className="text-2xl font-black leading-snug tracking-tight text-[#2C2420] sm:text-[1.7rem]"
        >
          이용해 주셔서 감사합니다.
        </h1>
        <p className="mt-3 text-base font-semibold leading-relaxed text-[#786B62]">
          SSMS 마켓은 운영이 종료되었습니다.
        </p>

        <div className="mt-7 border-t border-[#EDE6DB] pt-5">
          <p className="text-xs leading-relaxed text-[#786B62]">
            그동안 SSMS 마켓에 보내 주신 관심과 참여에 감사드립니다.
          </p>
        </div>
      </section>
    </main>
  );
}

export default App;
