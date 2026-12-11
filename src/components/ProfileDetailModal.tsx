import React, { useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  X,
  Heart,
  MapPin,
  Briefcase,
  Sparkles,
  ChevronLeft,
  ChevronRight,
  ChevronDown,
} from 'lucide-react';
import { Profile } from '../types/dating';

interface ProfileDetailModalProps {
  profile: Profile | null;
  onClose: () => void;
  onSwipe: (profileId: string, direction: 'left' | 'right') => void;
}

export const ProfileDetailModal: React.FC<ProfileDetailModalProps> = ({
  profile,
  onClose,
  onSwipe,
}) => {
  const [photoIndex, setPhotoIndex] = useState(0);

  if (!profile) return null;

  const handleAction = (direction: 'left' | 'right') => {
    const id = profile.id;
    onClose();
    onSwipe(id, direction);
  };

  return (
    <AnimatePresence>
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        className="fixed inset-0 z-50 flex items-end md:items-center justify-center bg-[#0D1117]/90 backdrop-blur-xl"
      >
        <motion.div
          initial={{ y: '100%', opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
          exit={{ y: '100%', opacity: 0 }}
          transition={{ type: 'spring', stiffness: 300, damping: 28 }}
          className="relative w-full max-w-[430px] h-[92dvh] md:h-[85vh] bg-[#0D1117] rounded-t-[32px] md:rounded-[32px] border border-white/15 shadow-[0_25px_70px_rgba(0,0,0,0.95)] flex flex-col overflow-hidden"
        >
          {/* Área da Foto em Destaque */}
          <div className="relative h-[52%] w-full shrink-0 overflow-hidden bg-[#131820]">
            <img
              src={profile.photos[photoIndex] || profile.photos[0]}
              alt={profile.name}
              className="w-full h-full object-cover object-center"
            />

            <div
              className="absolute inset-0 pointer-events-none"
              style={{
                background:
                  'linear-gradient(180deg, rgba(13,17,23,0.45) 0%, rgba(13,17,23,0) 35%, rgba(13,17,23,0.92) 100%)',
              }}
            />

            {/* Barras de Progresso de Fotos */}
            {profile.photos.length > 1 && (
              <div className="absolute top-3.5 left-4 right-4 z-20 flex gap-1.5">
                {profile.photos.map((_, idx) => (
                  <div
                    key={idx}
                    className="h-1 flex-1 rounded-full overflow-hidden bg-white/25"
                  >
                    <div
                      className={`h-full transition-all duration-300 rounded-full ${
                        idx === photoIndex
                          ? 'w-full bg-white shadow-[0_0_8px_#FFFFFF]'
                          : idx < photoIndex
                          ? 'w-full bg-white/70'
                          : 'w-0'
                      }`}
                    />
                  </div>
                ))}
              </div>
            )}

            {/* Botão Fechar (Descer) */}
            <button
              type="button"
              onClick={onClose}
              aria-label="Fechar perfil"
              className="absolute bottom-4 right-4 z-30 w-10 h-10 rounded-full bg-[#8B5CF6] hover:bg-[#7C3AED] text-white flex items-center justify-center shadow-[0_0_20px_rgba(139,92,246,0.6)] transition-all active:scale-90"
            >
              <ChevronDown className="w-5 h-5" />
            </button>

            {/* Navegação entre fotos */}
            {profile.photos.length > 1 && (
              <div className="absolute inset-x-0 top-12 bottom-16 z-20 flex justify-between items-center px-2">
                <button
                  type="button"
                  onClick={() =>
                    setPhotoIndex((prev) =>
                      prev > 0 ? prev - 1 : profile.photos.length - 1
                    )
                  }
                  className="p-2 rounded-full bg-[#0D1117]/55 backdrop-blur-md border border-white/15 text-white hover:bg-[#8B5CF6]/60 transition-colors"
                  aria-label="Foto anterior"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() =>
                    setPhotoIndex((prev) =>
                      prev < profile.photos.length - 1 ? prev + 1 : 0
                    )
                  }
                  className="p-2 rounded-full bg-[#0D1117]/55 backdrop-blur-md border border-white/15 text-white hover:bg-[#8B5CF6]/60 transition-colors"
                  aria-label="Próxima foto"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>
            )}

            {/* Nome, Idade e Status no rodapé da foto */}
            <div className="absolute bottom-4 left-5 right-16 z-20">
              <div className="flex items-center gap-2 mb-1">
                <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-[#0D1117]/70 backdrop-blur-md border border-white/10 text-[11px] font-semibold text-emerald-400">
                  <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
                  Online agora
                </span>
                {profile.is_ai && (
                  <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-[#8B5CF6]/25 backdrop-blur-md border border-[#8B5CF6]/45 text-[11px] font-semibold text-[#C4B5FD]">
                    <Sparkles className="w-3 h-3 text-[#A78BFA]" />
                    IA Ativa
                  </span>
                )}
              </div>
              <h2 className="text-2xl font-extrabold tracking-tight text-white flex items-baseline gap-2">
                <span>{profile.name}</span>
                <span className="text-xl font-semibold text-white/80">
                  {profile.age}
                </span>
              </h2>
            </div>
          </div>

          {/* Conteúdo Rolável: Cargo, Distância, Bio e Gostos */}
          <div className="flex-1 overflow-y-auto px-5 py-4 space-y-4 no-scrollbar">
            {/* Cargo e Distância */}
            <div className="space-y-2 pb-3 border-b border-white/10">
              {profile.occupation && (
                <div className="flex items-center gap-2 text-sm font-medium text-white/90">
                  <Briefcase className="w-4 h-4 text-[#A78BFA] shrink-0" />
                  <span>{profile.occupation}</span>
                </div>
              )}
              <div className="flex items-center gap-2 text-xs font-medium text-white/70">
                <MapPin className="w-4 h-4 text-[#8B5CF6] shrink-0" />
                <span>a {profile.distance} km de você</span>
              </div>
            </div>

            {/* Bio */}
            <div>
              <h3 className="text-xs font-bold uppercase tracking-wider text-white/55 mb-1.5">
                Sobre mim
              </h3>
              <p className="text-sm leading-relaxed text-white/90">
                {profile.bio}
              </p>
            </div>

            {/* Gostos / Interesses */}
            {profile.interests && profile.interests.length > 0 && (
              <div>
                <h3 className="text-xs font-bold uppercase tracking-wider text-white/55 mb-2">
                  Gostos & Interesses
                </h3>
                <div className="flex flex-wrap gap-2">
                  {profile.interests.map((tag) => (
                    <span
                      key={tag}
                      className="px-3 py-1 rounded-full text-xs font-semibold bg-[#8B5CF6]/15 text-[#DDD6FE] border border-[#8B5CF6]/35"
                    >
                      {tag}
                    </span>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* Barra Inferior Fixa com Ações de Nope / Like */}
          <div className="px-6 py-3.5 border-t border-white/10 bg-[#0D1117]/95 flex items-center justify-center gap-6 shrink-0">
            <button
              type="button"
              onClick={() => handleAction('left')}
              aria-label="Passar perfil"
              className="w-14 h-14 rounded-full bg-[#131820] hover:bg-rose-500/15 border border-rose-500/40 text-rose-400 flex items-center justify-center shadow-lg transition-all active:scale-90"
            >
              <X className="w-7 h-7 stroke-[2.5]" />
            </button>

            <button
              type="button"
              onClick={() => handleAction('right')}
              aria-label="Curtir perfil"
              className="w-16 h-16 rounded-full bg-[#8B5CF6] hover:bg-[#7C3AED] text-white flex items-center justify-center shadow-[0_0_30px_rgba(139,92,246,0.65)] transition-all active:scale-90"
            >
              <Heart className="w-7 h-7 fill-white" />
            </button>
          </div>
        </motion.div>
      </motion.div>
    </AnimatePresence>
  );
};
