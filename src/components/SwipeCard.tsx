import React, { useState } from 'react';
import { motion, PanInfo, useMotionValue, useTransform } from 'framer-motion';
import {
  MapPin,
  Sparkles,
  Briefcase,
  ChevronLeft,
  ChevronRight,
  Info,
} from 'lucide-react';
import { Profile } from '../types/dating';

interface SwipeCardProps {
  profile: Profile;
  isTopCard: boolean;
  stackIndex: number;
  onSwipe: (profileId: string, direction: 'left' | 'right') => void;
  onOpenProfile?: (profile: Profile) => void;
}

export const SwipeCard: React.FC<SwipeCardProps> = ({
  profile,
  isTopCard,
  stackIndex,
  onSwipe,
  onOpenProfile,
}) => {
  const [photoIndex, setPhotoIndex] = useState(0);
  const [exitX, setExitX] = useState<number | null>(null);

  const x = useMotionValue(0);
  const rotate = useTransform(x, [-220, 0, 220], [-13, 0, 13]);
  const likeOpacity = useTransform(x, [25, 120], [0, 1]);
  const nopeOpacity = useTransform(x, [-25, -120], [0, 1]);
  const cardGlowOpacity = useTransform(x, [-160, 0, 160], [0.9, 0.55, 1]);

  const handleDragEnd = (
    _event: MouseEvent | TouchEvent | PointerEvent,
    info: PanInfo
  ) => {
    const threshold = 105;
    const velocityThreshold = 500;

    if (info.offset.x > threshold || info.velocity.x > velocityThreshold) {
      setExitX(420);
      onSwipe(profile.id, 'right');
    } else if (
      info.offset.x < -threshold ||
      info.velocity.x < -velocityThreshold
    ) {
      setExitX(-420);
      onSwipe(profile.id, 'left');
    }
  };

  const handleNextPhoto = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (photoIndex < profile.photos.length - 1) {
      setPhotoIndex((prev) => prev + 1);
    } else {
      setPhotoIndex(0);
    }
  };

  const handlePrevPhoto = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (photoIndex > 0) {
      setPhotoIndex((prev) => prev - 1);
    } else {
      setPhotoIndex(profile.photos.length - 1);
    }
  };

  const scale = isTopCard ? 1 : Math.max(0.92, 1 - stackIndex * 0.045);
  const translateY = isTopCard ? 0 : stackIndex * 12;

  return (
    <motion.div
      style={{
        x: isTopCard ? x : 0,
        rotate: isTopCard ? rotate : 0,
        zIndex: 30 - stackIndex,
      }}
      initial={{ scale: 0.94, opacity: 0, y: 20 }}
      animate={{
        scale,
        y: translateY,
        opacity: stackIndex > 2 ? 0 : 1 - stackIndex * 0.18,
      }}
      exit={{
        x: exitX ?? 380,
        opacity: 0,
        scale: 0.9,
        transition: { duration: 0.26, ease: 'easeOut' },
      }}
      transition={{ type: 'spring', stiffness: 300, damping: 26 }}
      drag={isTopCard ? 'x' : false}
      dragConstraints={{ left: 0, right: 0 }}
      dragElastic={0.85}
      onDragEnd={isTopCard ? handleDragEnd : undefined}
      onTap={() => {
        if (isTopCard && onOpenProfile) {
          onOpenProfile(profile);
        }
      }}
      className={`absolute inset-0 rounded-[28px] overflow-hidden select-none ${
        isTopCard
          ? 'cursor-pointer active:cursor-grabbing shadow-[0_22px_60px_-12px_rgba(0,0,0,0.92)] border border-white/15'
          : 'pointer-events-none border border-white/5'
      }`}
    >
      {/* Pontos de luz radiais (Radial Light Points) destacando o card ativo no topo da pilha */}
      {isTopCard && (
        <motion.div
          style={{ opacity: cardGlowOpacity }}
          className="absolute inset-0 pointer-events-none z-10 radial-card-spotlight"
        />
      )}

      {/* Ponto de luz radial superior direito (Roxo + Dark Olive) */}
      {isTopCard && (
        <>
          <div className="absolute -top-16 -right-16 w-52 h-52 rounded-full bg-[#8B5CF6]/25 blur-3xl pointer-events-none z-10" />
          <div className="absolute -bottom-16 -left-12 w-60 h-60 rounded-full bg-[#2F4536]/55 blur-3xl pointer-events-none z-10" />
        </>
      )}

      {/* Foto de Perfil em Tela Cheia */}
      <img
        src={profile.photos[photoIndex]}
        alt={profile.name}
        draggable={false}
        className="w-full h-full object-cover object-center pointer-events-none select-none"
      />

      {/* Gradiente Dark Olive + Matte Black sobre a imagem */}
      <div
        className="absolute inset-0 pointer-events-none"
        style={{
          background:
            'linear-gradient(180deg, rgba(13,17,23,0.45) 0%, rgba(26,36,30,0.08) 45%, rgba(26,36,30,0.68) 78%, rgba(13,17,23,0.96) 100%)',
        }}
      />

      {/* Barras de Progresso de Fotos no Topo */}
      <div className="absolute top-3.5 left-4 right-4 z-20 flex gap-1.5">
        {profile.photos.map((_, idx) => (
          <div
            key={idx}
            className="h-1 flex-1 rounded-full overflow-hidden bg-white/25 backdrop-blur-sm"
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

      {/* Cabeçalho do Card: Distância & Status IA */}
      <div className="absolute top-7 left-4 right-4 z-20 flex items-center justify-between">
        <div className="flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#0D1117]/65 backdrop-blur-md border border-white/10 text-xs font-medium text-white/90">
          <MapPin className="w-3.5 h-3.5 text-[#A78BFA]" />
          <span>a {profile.distance} km de você</span>
        </div>

        {profile.is_ai && (
          <div className="flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#1A241E]/85 backdrop-blur-md border border-[#8B5CF6]/45 text-[11px] font-semibold text-white shadow-[0_0_15px_rgba(139,92,246,0.3)]">
            <Sparkles className="w-3 h-3 text-[#A78BFA]" />
            <span>IA Ativa</span>
          </div>
        )}
      </div>

      {/* Zonas Laterais de Toque para Trocar de Foto (centro livre para abrir o perfil) */}
      {isTopCard && profile.photos.length > 1 && (
        <>
          <button
            type="button"
            aria-label="Foto anterior"
            onPointerDown={(e) => e.stopPropagation()}
            onClick={handlePrevPhoto}
            className="absolute left-0 top-14 bottom-32 w-1/4 z-20 flex items-center justify-start pl-2 opacity-0 hover:opacity-100 transition-opacity focus:outline-none"
          >
            <span className="p-1.5 rounded-full bg-[#0D1117]/55 backdrop-blur-md border border-white/10 text-white/85">
              <ChevronLeft className="w-4 h-4" />
            </span>
          </button>
          <button
            type="button"
            aria-label="Próxima foto"
            onPointerDown={(e) => e.stopPropagation()}
            onClick={handleNextPhoto}
            className="absolute right-0 top-14 bottom-32 w-1/4 z-20 flex items-center justify-end pr-2 opacity-0 hover:opacity-100 transition-opacity focus:outline-none"
          >
            <span className="p-1.5 rounded-full bg-[#0D1117]/55 backdrop-blur-md border border-white/10 text-white/85">
              <ChevronRight className="w-4 h-4" />
            </span>
          </button>
        </>
      )}

      {/* Selos Dinâmicos de Swipe: LIKE (Direita) e NOPE (Esquerda) */}
      {isTopCard && (
        <>
          <motion.div
            style={{ opacity: likeOpacity }}
            className="absolute top-16 left-5 z-30 pointer-events-none -rotate-12 border-2 border-[#8B5CF6] bg-[#8B5CF6]/25 backdrop-blur-md px-4 py-1.5 rounded-xl shadow-[0_0_25px_rgba(139,92,246,0.55)]"
          >
            <span className="text-xl font-extrabold tracking-widest text-white uppercase">
              LIKE
            </span>
          </motion.div>

          <motion.div
            style={{ opacity: nopeOpacity }}
            className="absolute top-16 right-5 z-30 pointer-events-none rotate-12 border-2 border-rose-500 bg-rose-500/20 backdrop-blur-md px-4 py-1.5 rounded-xl shadow-[0_0_25px_rgba(244,63,94,0.45)]"
          >
            <span className="text-xl font-extrabold tracking-widest text-rose-100 uppercase">
              NOPE
            </span>
          </motion.div>
        </>
      )}

      {/* Painel Inferior Limpo: Apenas Nome, Cargo e Status Online */}
      <div className="absolute bottom-3 left-3 right-3 z-20 rounded-2xl p-4 glass-olive shadow-[0_12px_32px_rgba(0,0,0,0.65)]">
        {/* Ponto de luz radial interno no painel glassmorphism */}
        <div className="absolute -top-8 right-6 w-28 h-28 rounded-full bg-[#8B5CF6]/25 blur-2xl pointer-events-none" />

        <div className="relative z-10 flex items-center justify-between gap-3">
          <div className="min-w-0">
            <div className="flex items-center gap-2.5">
              <h2 className="text-2xl font-extrabold tracking-tight text-white truncate">
                {profile.name}
              </h2>
              <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-emerald-400 shrink-0">
                <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
                Online agora
              </span>
            </div>

            {profile.occupation && (
              <div className="flex items-center gap-1.5 mt-1 text-xs font-medium text-white/80 truncate">
                <Briefcase className="w-3.5 h-3.5 text-[#A78BFA] shrink-0" />
                <span className="truncate">{profile.occupation}</span>
              </div>
            )}
          </div>

          {isTopCard && (
            <button
              type="button"
              onPointerDown={(e) => e.stopPropagation()}
              onClick={(e) => {
                e.stopPropagation();
                onOpenProfile?.(profile);
              }}
              aria-label="Ver perfil completo"
              className="shrink-0 w-9 h-9 rounded-full bg-white/10 hover:bg-[#8B5CF6] border border-white/15 flex items-center justify-center text-white transition-all"
              title="Toque na foto para ver bio e gostos"
            >
              <Info className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>
    </motion.div>
  );
};
