import React, { useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  X,
  FileSpreadsheet,
  Webhook,
  RefreshCw,
  Download,
  CheckCircle2,
  AlertCircle,
  Loader2,
} from 'lucide-react';
import { LLMWebhookConfig } from '../types/dating';
import { buildSampleProfilesCsv } from '../services/googleSheetsService';

interface SettingsModalProps {
  isOpen: boolean;
  onClose: () => void;
  sheetUrl: string;
  sheetSyncStatus: 'idle' | 'loading' | 'success' | 'error';
  sheetSyncMessage: string | null;
  onChangeSheetUrl: (url: string) => void;
  onSyncSheet: () => Promise<void>;
  webhookConfig: LLMWebhookConfig;
  onUpdateWebhookConfig: (config: Partial<LLMWebhookConfig>) => void;
}

export const SettingsModal: React.FC<SettingsModalProps> = ({
  isOpen,
  onClose,
  sheetUrl,
  sheetSyncStatus,
  sheetSyncMessage,
  onChangeSheetUrl,
  onSyncSheet,
  webhookConfig,
  onUpdateWebhookConfig,
}) => {
  const [activeSection, setActiveSection] = useState<'sheets' | 'webhook'>(
    'sheets'
  );

  if (!isOpen) return null;

  const handleDownloadSampleCsv = () => {
    const csvContent = buildSampleProfilesCsv();
    const blob = new Blob(['\uFEFF' + csvContent], {
      type: 'text/csv;charset=utf-8;',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'maktub-perfis-modelo.csv';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  return (
    <AnimatePresence>
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#0D1117]/85 backdrop-blur-md"
      >
        <motion.div
          initial={{ scale: 0.92, y: 12 }}
          animate={{ scale: 1, y: 0 }}
          exit={{ scale: 0.92, opacity: 0 }}
          className="w-full max-w-sm max-h-[88vh] flex flex-col rounded-3xl glass-olive border border-white/15 shadow-2xl overflow-hidden"
        >
          {/* Cabeçalho */}
          <div className="p-4 border-b border-white/10 bg-[#0D1117]/75">
            <div className="flex items-center justify-between mb-3">
              <h3 className="text-sm font-extrabold text-white">
                Configurações do Sistema
              </h3>
              <button
                type="button"
                onClick={onClose}
                className="p-1.5 rounded-xl bg-white/5 hover:bg-white/10 text-white/60 hover:text-white"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-2 p-1 rounded-2xl bg-[#0D1117] border border-white/10">
              <button
                type="button"
                onClick={() => setActiveSection('sheets')}
                className={`py-2 px-2.5 rounded-xl text-xs font-extrabold flex items-center justify-center gap-1.5 transition-all ${
                  activeSection === 'sheets'
                    ? 'bg-[#8B5CF6] text-white shadow-[0_0_16px_rgba(139,92,246,0.5)]'
                    : 'text-white/60 hover:text-white'
                }`}
              >
                <FileSpreadsheet className="w-3.5 h-3.5" />
                <span>Google Sheets</span>
              </button>

              <button
                type="button"
                onClick={() => setActiveSection('webhook')}
                className={`py-2 px-2.5 rounded-xl text-xs font-extrabold flex items-center justify-center gap-1.5 transition-all ${
                  activeSection === 'webhook'
                    ? 'bg-[#8B5CF6] text-white shadow-[0_0_16px_rgba(139,92,246,0.5)]'
                    : 'text-white/60 hover:text-white'
                }`}
              >
                <Webhook className="w-3.5 h-3.5" />
                <span>Webhook LLM</span>
              </button>
            </div>
          </div>

          {/* Conteúdo */}
          <div className="flex-1 overflow-y-auto p-4 space-y-3.5 no-scrollbar">
            {activeSection === 'sheets' ? (
              <>
                <p className="text-xs text-white/75 leading-relaxed">
                  Conecte uma planilha do <strong>Google Sheets</strong> para
                  alimentar e atualizar os perfis e fotos em tempo real sem
                  precisar alterar o código.
                </p>

                <div>
                  <label className="block text-[11px] font-semibold text-white/75 mb-1">
                    Link da Planilha (Google Sheets)
                  </label>
                  <input
                    type="text"
                    value={sheetUrl}
                    onChange={(e) => onChangeSheetUrl(e.target.value)}
                    placeholder="https://docs.google.com/spreadsheets/d/..."
                    className="w-full px-3 py-2.5 rounded-xl bg-[#0D1117] border border-white/15 text-xs text-white placeholder-white/35 focus:border-[#8B5CF6] focus:outline-none"
                  />
                </div>

                {/* Feedback de Status */}
                {sheetSyncMessage && (
                  <div
                    className={`p-3 rounded-xl border text-xs flex items-start gap-2 ${
                      sheetSyncStatus === 'success'
                        ? 'bg-emerald-500/15 border-emerald-400/40 text-emerald-300'
                        : sheetSyncStatus === 'error'
                        ? 'bg-rose-500/15 border-rose-400/40 text-rose-300'
                        : 'bg-[#8B5CF6]/15 border-[#8B5CF6]/40 text-[#DDD6FE]'
                    }`}
                  >
                    {sheetSyncStatus === 'success' ? (
                      <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
                    ) : sheetSyncStatus === 'error' ? (
                      <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                    ) : (
                      <Loader2 className="w-4 h-4 shrink-0 mt-0.5 animate-spin" />
                    )}
                    <span className="leading-relaxed">{sheetSyncMessage}</span>
                  </div>
                )}

                <div className="flex flex-col gap-2">
                  <button
                    type="button"
                    disabled={sheetSyncStatus === 'loading'}
                    onClick={onSyncSheet}
                    className="w-full py-3 px-4 rounded-xl bg-[#8B5CF6] hover:bg-[#7C3AED] disabled:opacity-50 text-xs font-extrabold text-white flex items-center justify-center gap-2 shadow-[0_0_20px_rgba(139,92,246,0.45)] transition-all"
                  >
                    {sheetSyncStatus === 'loading' ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <RefreshCw className="w-4 h-4" />
                    )}
                    <span>Sincronizar Planilha Agora</span>
                  </button>

                  <button
                    type="button"
                    onClick={handleDownloadSampleCsv}
                    className="w-full py-2.5 px-4 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-xs font-bold text-white/85 flex items-center justify-center gap-2 transition-all"
                  >
                    <Download className="w-3.5 h-3.5 text-[#A78BFA]" />
                    <span>Baixar Planilha Modelo (.csv)</span>
                  </button>
                </div>

                {/* Instruções rápidas */}
                <div className="p-3 rounded-2xl bg-[#0D1117]/70 border border-white/10 space-y-1.5 text-[11px] text-white/70">
                  <p className="font-bold text-white">Como usar:</p>
                  <p>
                    1. Baixe o modelo CSV acima e importe no{' '}
                    <strong>Google Sheets</strong>.
                  </p>
                  <p>
                    2. Em <em>Arquivo → Compartilhar → Publicar na Web</em>,
                    escolha <strong>CSV</strong> (ou deixe o link público para
                    leitura) e cole a URL acima.
                  </p>
                  <p>
                    3. Na coluna <code className="text-[#A78BFA]">photos</code>,
                    cole links diretos de imagens ou links públicos do Google
                    Drive separados por <code className="text-[#A78BFA]">;</code>.
                  </p>
                </div>
              </>
            ) : (
              <>
                <p className="text-xs text-white/70 leading-relaxed">
                  Por padrão, os perfis com{' '}
                  <code className="text-[#A78BFA]">is_ai: true</code> utilizam o
                  simulador contextual integrado com delay realista de{' '}
                  <strong>2 a 3 segundos</strong>. Você também pode ativar um
                  Webhook externo ou a API da OpenAI abaixo:
                </p>

                <div className="space-y-3 text-left">
                  <label className="flex items-center justify-between p-3 rounded-2xl bg-[#0D1117]/70 border border-white/10 cursor-pointer">
                    <span className="text-xs font-semibold text-white">
                      Habilitar Webhook / OpenAI Live
                    </span>
                    <input
                      type="checkbox"
                      checked={webhookConfig.enabled}
                      onChange={(e) =>
                        onUpdateWebhookConfig({ enabled: e.target.checked })
                      }
                      className="w-4 h-4 accent-[#8B5CF6]"
                    />
                  </label>

                  <div>
                    <label className="block text-[11px] font-semibold text-white/70 mb-1">
                      Endpoint URL (OpenAI ou Webhook Custom)
                    </label>
                    <input
                      type="text"
                      value={webhookConfig.endpointUrl}
                      onChange={(e) =>
                        onUpdateWebhookConfig({ endpointUrl: e.target.value })
                      }
                      placeholder="https://api.openai.com/v1/chat/completions"
                      className="w-full px-3 py-2 rounded-xl bg-[#0D1117] border border-white/15 text-xs text-white focus:border-[#8B5CF6] focus:outline-none"
                    />
                  </div>

                  <div>
                    <label className="block text-[11px] font-semibold text-white/70 mb-1">
                      Bearer Token / OpenAI API Key (Opcional)
                    </label>
                    <input
                      type="password"
                      value={webhookConfig.apiKey}
                      onChange={(e) =>
                        onUpdateWebhookConfig({ apiKey: e.target.value })
                      }
                      placeholder="sk-..."
                      className="w-full px-3 py-2 rounded-xl bg-[#0D1117] border border-white/15 text-xs text-white focus:border-[#8B5CF6] focus:outline-none"
                    />
                  </div>
                </div>

                <button
                  type="button"
                  onClick={onClose}
                  className="mt-2 w-full py-2.5 rounded-xl bg-[#8B5CF6] hover:bg-[#7C3AED] text-xs font-bold text-white shadow-[0_0_20px_rgba(139,92,246,0.4)] transition-all"
                >
                  Salvar & Voltar
                </button>
              </>
            )}
          </div>
        </motion.div>
      </motion.div>
    </AnimatePresence>
  );
};
