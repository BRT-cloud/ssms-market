import { CheckCircle2, Cloud, Database, Loader2, ShieldCheck, X } from 'lucide-react';
import { useState } from 'react';
import { getConnectionConfig, saveConnectionConfig, setStoredToken } from '../api/config';
import { testGasConnection } from '../api/gasApi';

interface ConnectionSettingsModalProps {
  open: boolean;
  onClose: () => void;
  onChanged: () => void;
}

export function ConnectionSettingsModal({
  open,
  onClose,
  onChanged,
}: ConnectionSettingsModalProps) {
  const initial = getConnectionConfig();
  const [gasUrl, setGasUrl] = useState(initial.gasUrl);
  const [appSecret, setAppSecret] = useState(initial.appSecret);
  const [testing, setTesting] = useState(false);
  const [testResult, setTestResult] = useState<{ ok: boolean; message: string } | null>(null);

  if (!open) return null;

  const handleTest = async () => {
    if (!gasUrl.trim()) {
      setTestResult({ ok: false, message: 'Google Apps Script 웹 앱 URL을 먼저 입력해 주세요.' });
      return;
    }
    setTesting(true);
    setTestResult(null);
    try {
      const res = await testGasConnection(gasUrl.trim(), appSecret.trim());
      setTestResult({
        ok: true,
        message: res.sheetsReady
          ? '연결 성공! 구글 스프레드시트 10개 시트가 모두 준비되어 있습니다.'
          : '웹 앱 연결은 성공했으나, Apps Script에서 setupSheets() 함수를 1회 실행해 주세요.',
      });
    } catch (err) {
      setTestResult({
        ok: false,
        message: err instanceof Error ? err.message : '연결에 실패했습니다.',
      });
    } finally {
      setTesting(false);
    }
  };

  const handleSaveGas = () => {
    if (!gasUrl.trim()) {
      setTestResult({ ok: false, message: '구글 시트 연동 시 웹 앱 URL이 필요합니다.' });
      return;
    }
    saveConnectionConfig({
      mode: 'gas',
      gasUrl: gasUrl.trim(),
      appSecret: appSecret.trim(),
    });
    setStoredToken('');
    onChanged();
    onClose();
  };

  const handleSwitchDemo = () => {
    saveConnectionConfig({
      mode: 'demo',
      gasUrl: gasUrl.trim(),
      appSecret: appSecret.trim(),
    });
    setStoredToken('');
    onChanged();
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs">
      <div className="w-full max-w-lg overflow-hidden rounded-3xl border border-[#EDE6DB] bg-white shadow-2xl">
        <div className="flex items-center justify-between border-b border-[#EDE6DB] bg-[#FAF7F2] px-6 py-4">
          <div className="flex items-center gap-2">
            <Cloud className="h-5 w-5 text-[#2F6F5E]" />
            <h3 className="text-base font-bold text-[#2C2420]">데이터 저장소 · Google Apps Script 연동</h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-[#786B62] hover:bg-white"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="space-y-4 p-6">
          <div className="rounded-2xl border border-[#EDE6DB] bg-[#FAF7F2] p-3.5 text-xs leading-relaxed text-[#786B62]">
            <p className="font-semibold text-[#2C2420]">현재 모드: {initial.mode === 'gas' ? 'Google Sheets 실서버 연동' : '브라우저 내장 데모 모드'}</p>
            <p className="mt-1">
              실제 학교 운영 시 <code className="rounded bg-white px-1 py-0.5 font-mono text-[11px]">gas/Code.gs</code>를 구글 스프레드시트에 배포한 뒤 웹 앱 URL을 아래에 입력해 주세요.
            </p>
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-bold text-[#2C2420]">
              Google Apps Script 웹 앱 URL
            </label>
            <input
              type="url"
              value={gasUrl}
              onChange={(e) => setGasUrl(e.target.value)}
              placeholder="https://script.google.com/macros/s/.../exec"
              className="w-full rounded-xl border border-[#EDE6DB] px-3.5 py-2.5 text-xs text-[#2C2420] outline-none focus:border-[#2F6F5E]"
            />
          </div>

          <div>
            <label className="mb-1.5 flex items-center gap-1 text-xs font-bold text-[#2C2420]">
              <ShieldCheck className="h-3.5 w-3.5 text-[#2F6F5E]" />
              선택: API 시크릿 키 (APP_SECRET 설정 시에만 입력)
            </label>
            <input
              type="password"
              value={appSecret}
              onChange={(e) => setAppSecret(e.target.value)}
              placeholder="비워두셔도 안전하게 작동합니다"
              className="w-full rounded-xl border border-[#EDE6DB] px-3.5 py-2.5 text-xs text-[#2C2420] outline-none focus:border-[#2F6F5E]"
            />
          </div>

          {testResult && (
            <div
              className={`flex items-start gap-2 rounded-xl p-3 text-xs ${
                testResult.ok
                  ? 'bg-[#E6F4EF] text-[#1F5647]'
                  : 'bg-[#FDECE8] text-[#A93D23]'
              }`}
            >
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{testResult.message}</span>
            </div>
          )}

          <div className="flex flex-wrap gap-2 pt-1">
            <button
              type="button"
              onClick={() => void handleTest()}
              disabled={testing}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#EDE6DB] bg-white px-4 py-2.5 text-xs font-bold text-[#2C2420] hover:bg-[#FAF7F2] disabled:opacity-50"
            >
              {testing && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
              연결 테스트
            </button>
            <button
              type="button"
              onClick={handleSaveGas}
              className="flex-1 rounded-xl bg-[#2F6F5E] px-4 py-2.5 text-xs font-bold text-white hover:bg-[#235447]"
            >
              구글 시트 연동으로 저장
            </button>
          </div>

          <div className="border-t border-[#EDE6DB] pt-3">
            <button
              type="button"
              onClick={handleSwitchDemo}
              className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl border border-[#EDE6DB] bg-[#FAF7F2] py-2.5 text-xs font-semibold text-[#786B62] hover:bg-[#F2EBE0]"
            >
              <Database className="h-3.5 w-3.5" />
              로컬 데모 모드로 전환 (서버 없이 즉시 체험)
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
