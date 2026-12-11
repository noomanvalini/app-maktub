import { GenderType, Profile } from '../types/dating';

export interface SheetSyncResult {
  discoveryProfiles: Profile[];
  lockedProfiles: Profile[];
  totalLoaded: number;
}

/**
 * Converte um link normal do Google Sheets (ex: /edit?usp=sharing) ou link já publicado
 * em uma URL direta de exportação CSV.
 */
export function normalizeGoogleSheetsCsvUrl(rawUrl: string): string {
  const trimmed = rawUrl.trim();
  if (!trimmed) return '';

  // Se já for um link de publicação CSV ou exportação CSV
  if (trimmed.includes('output=csv') || trimmed.includes('format=csv')) {
    return trimmed;
  }

  // Se for um link publicado sem o output=csv (ex: /pubhtml)
  if (trimmed.includes('/pubhtml')) {
    return trimmed.replace('/pubhtml', '/pub?output=csv');
  }

  // Extrai o ID da planilha de URLs padrão: https://docs.google.com/spreadsheets/d/<ID>/edit...
  const match = trimmed.match(/\/spreadsheets\/d\/([a-zA-Z0-9-_]+)/);
  if (match && match[1]) {
    const sheetId = match[1];
    const gidMatch = trimmed.match(/[?#&]gid=([0-9]+)/);
    const gidParam = gidMatch && gidMatch[1] ? `&gid=${gidMatch[1]}` : '';
    return `https://docs.google.com/spreadsheets/d/${sheetId}/export?format=csv${gidParam}`;
  }

  return trimmed;
}

/**
 * Se o usuário colar um link de compartilhamento do Google Drive na coluna de fotos,
 * converte para o formato direto de imagem exibível em <img>.
 */
export function normalizeImageUrl(url: string): string {
  const trimmed = url.trim();
  if (!trimmed) return '';

  const driveFileMatch = trimmed.match(
    /drive\.google\.com\/file\/d\/([a-zA-Z0-9-_]+)/
  );
  if (driveFileMatch && driveFileMatch[1]) {
    return `https://lh3.googleusercontent.com/d/${driveFileMatch[1]}`;
  }

  const driveOpenMatch = trimmed.match(
    /drive\.google\.com\/open\?id=([a-zA-Z0-9-_]+)/
  );
  if (driveOpenMatch && driveOpenMatch[1]) {
    return `https://lh3.googleusercontent.com/d/${driveOpenMatch[1]}`;
  }

  return trimmed;
}

/**
 * Parser CSV compatível com RFC 4180 (suporta vírgulas e quebras de linha dentro de aspas).
 */
export function parseCsvRows(csvText: string): string[][] {
  const rows: string[][] = [];
  let currentRow: string[] = [];
  let currentField = '';
  let inQuotes = false;

  const normalized = csvText.replace(/\r\n/g, '\n').replace(/\r/g, '\n');

  for (let i = 0; i < normalized.length; i++) {
    const char = normalized[i];
    const nextChar = normalized[i + 1];

    if (inQuotes) {
      if (char === '"' && nextChar === '"') {
        currentField += '"';
        i++;
      } else if (char === '"') {
        inQuotes = false;
      } else {
        currentField += char;
      }
    } else {
      if (char === '"') {
        inQuotes = true;
      } else if (char === ',') {
        currentRow.push(currentField.trim());
        currentField = '';
      } else if (char === '\n') {
        currentRow.push(currentField.trim());
        if (currentRow.some((cell) => cell !== '')) {
          rows.push(currentRow);
        }
        currentRow = [];
        currentField = '';
      } else {
        currentField += char;
      }
    }
  }

  if (currentField !== '' || currentRow.length > 0) {
    currentRow.push(currentField.trim());
    if (currentRow.some((cell) => cell !== '')) {
      rows.push(currentRow);
    }
  }

  return rows;
}

function parseBooleanFlag(value: string | undefined, defaultValue: boolean): boolean {
  if (!value) return defaultValue;
  const v = value.trim().toLowerCase();
  if (['true', '1', 'sim', 's', 'yes', 'y', 'verdadeiro'].includes(v)) {
    return true;
  }
  if (['false', '0', 'nao', 'não', 'n', 'no', 'falso'].includes(v)) {
    return false;
  }
  return defaultValue;
}

function parseGender(value: string | undefined): GenderType {
  const v = (value || '').trim().toLowerCase();
  if (['homem', 'masculino', 'm', 'male', 'man'].includes(v)) {
    return 'homem';
  }
  return 'mulher';
}

function splitListField(value: string | undefined): string[] {
  if (!value) return [];
  const separator = value.includes(';') ? ';' : ',';
  return value
    .split(separator)
    .map((item) => item.trim())
    .filter(Boolean);
}

/**
 * Busca e converte os dados de uma planilha pública do Google Sheets em perfis do Maktub.
 */
export async function fetchProfilesFromGoogleSheet(
  rawUrl: string
): Promise<SheetSyncResult> {
  const csvUrl = normalizeGoogleSheetsCsvUrl(rawUrl);
  if (!csvUrl) {
    throw new Error('Informe o link da planilha do Google Sheets.');
  }

  const cacheBuster = csvUrl.includes('?') ? `&_t=${Date.now()}` : `?_t=${Date.now()}`;
  const response = await fetch(`${csvUrl}${cacheBuster}`);

  if (!response.ok) {
    throw new Error(
      `Não foi possível acessar a planilha (Status ${response.status}). Verifique se ela está publicada na web ou como pública.`
    );
  }

  const csvText = await response.text();
  if (
    csvText.trim().startsWith('<!DOCTYPE html') ||
    csvText.trim().startsWith('<html')
  ) {
    throw new Error(
      'O link retornou uma página HTML em vez de CSV. Publique a planilha na web como CSV (Arquivo > Compartilhar > Publicar na Web > CSV) ou libere o acesso público.'
    );
  }

  const rows = parseCsvRows(csvText);
  if (rows.length < 2) {
    throw new Error('A planilha está vazia ou não possui linhas de perfis.');
  }

  const headers = rows[0].map((h) => h.trim().toLowerCase());
  const getCol = (row: string[], ...aliases: string[]): string => {
    for (const alias of aliases) {
      const idx = headers.indexOf(alias.toLowerCase());
      if (idx !== -1 && row[idx] !== undefined) {
        return row[idx].trim();
      }
    }
    return '';
  };

  const discoveryProfiles: Profile[] = [];
  const lockedProfiles: Profile[] = [];

  for (let i = 1; i < rows.length; i++) {
    const row = rows[i];
    const name = getCol(row, 'name', 'nome');
    if (!name) continue;

    const rawPhotos = splitListField(getCol(row, 'photos', 'fotos', 'foto', 'imagem'));
    const photos = rawPhotos
      .map(normalizeImageUrl)
      .filter(Boolean);

    if (photos.length === 0) {
      photos.push(
        'https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&w=900&q=85'
      );
    }

    const ageParsed = parseInt(getCol(row, 'age', 'idade'), 10);
    const distanceParsed = parseFloat(
      getCol(row, 'distance', 'distancia', 'distância').replace(',', '.')
    );
    const matchRateRaw = getCol(row, 'match_rate', 'chance_match');
    const matchRateParsed = matchRateRaw
      ? parseFloat(matchRateRaw.replace(',', '.'))
      : NaN;

    const id = getCol(row, 'id') || `sheet-profile-${i}`;
    const occupation = getCol(row, 'occupation', 'cargo', 'profissao', 'profissão');
    const bio =
      getCol(row, 'bio', 'descricao', 'descrição') ||
      `Oi! Sou ${name}, adoraria conversar e descobrir o que temos em comum.`;
    const interests = splitListField(
      getCol(row, 'interests', 'gostos', 'interesses')
    );
    const isAi = parseBooleanFlag(getCol(row, 'is_ai', 'ia'), true);
    const isLockedVip = parseBooleanFlag(
      getCol(row, 'locked_vip', 'vip', 'curtida_bloqueada'),
      false
    );

    const vibe =
      getCol(row, 'vibe', 'personalidade') || 'Espontânea, curiosa e envolvente';
    const openingMessages = splitListField(
      getCol(row, 'opening_message', 'opening_messages', 'mensagem_inicial')
    );
    const contextualReplies = splitListField(
      getCol(row, 'contextual_replies', 'respostas_ia')
    );
    const systemPrompt =
      getCol(row, 'system_prompt', 'prompt') ||
      `Você é ${name}, ${!isNaN(ageParsed) ? ageParsed : 25} anos, ${occupation || 'usuário do Maktub'}. ${bio}. Responda em português de forma natural e curta.`;

    const profile: Profile = {
      id,
      name,
      age: !isNaN(ageParsed) && ageParsed >= 18 ? ageParsed : 25,
      gender: parseGender(getCol(row, 'gender', 'genero', 'gênero', 'sexo')),
      occupation: occupation || undefined,
      bio,
      photos,
      distance: !isNaN(distanceParsed) ? distanceParsed : 3.0,
      is_ai: isAi,
      matchRate:
        !isNaN(matchRateParsed) && matchRateParsed >= 0 && matchRateParsed <= 1
          ? matchRateParsed
          : undefined,
      interests: interests.length > 0 ? interests : ['Conversas', 'Música', 'Café'],
      ai_persona: isAi
        ? {
            vibe,
            systemPrompt,
            openingMessages:
              openingMessages.length > 0
                ? openingMessages
                : [`Oi! Que bom que demos match aqui no Maktub ✨ Tudo bem?`],
            contextualReplies:
              contextualReplies.length > 0
                ? contextualReplies
                : [
                    'Adorei a sua resposta! Me conta mais sobre o que você gosta de fazer.',
                    'Hahaha verdade! E como está sendo a sua semana por aí?',
                    'Que sintonia boa! O que você acha de marcarmos um café ou drink essa semana?',
                  ],
          }
        : undefined,
    };

    if (isLockedVip) {
      lockedProfiles.push(profile);
    } else {
      discoveryProfiles.push(profile);
    }
  }

  if (discoveryProfiles.length === 0 && lockedProfiles.length === 0) {
    throw new Error(
      'Nenhum perfil válido encontrado. Verifique se as colunas "name" e "photos" estão preenchidas.'
    );
  }

  return {
    discoveryProfiles,
    lockedProfiles,
    totalLoaded: discoveryProfiles.length + lockedProfiles.length,
  };
}

/**
 * Gera um CSV modelo pronto para importar no Google Sheets.
 */
export function buildSampleProfilesCsv(): string {
  const headers = [
    'id',
    'name',
    'age',
    'gender',
    'occupation',
    'distance',
    'bio',
    'interests',
    'photos',
    'is_ai',
    'vibe',
    'opening_message',
    'locked_vip',
  ];

  const sampleRows = [
    [
      'sheet-01',
      'Maya Linhares',
      '25',
      'mulher',
      'Diretora de Arte & DJ',
      '2.4',
      'Viciada em cafés especiais, vinis e conversas que passam da meia-noite.',
      'Synthwave; Café; Design; Vinil',
      'https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&w=900&q=85; https://images.unsplash.com/photo-1517841905240-472988babdf9?auto=format&fit=crop&w=900&q=85',
      'true',
      'Criativa e espontânea',
      'Oi! Já vou avisando que julgo pessoas pelo pedido de café. Qual é o seu?',
      'false',
    ],
    [
      'sheet-02',
      'Lucas Valente',
      '28',
      'homem',
      'Arquiteto & Chef Amador',
      '4.1',
      'Projetando prédios de dia e testando receitas de risoto à noite.',
      'Gastronomia; Arquitetura; Vinhos',
      'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?auto=format&fit=crop&w=900&q=85',
      'true',
      'Charmoso e bem-humorado',
      'Match confirmado! Risoto de cogumelos ou massa artesanal?',
      'false',
    ],
    [
      'sheet-03',
      'Isabela Vasconcelos',
      '24',
      'mulher',
      'Modelo Editorial',
      '1.9',
      'Apaixonada por cinema francês e encontros espontâneos.',
      'Cinema; Fotografia; Rooftops',
      'https://images.unsplash.com/photo-1524504388940-b1c1722653e1?auto=format&fit=crop&w=900&q=85',
      'true',
      'Romântica e envolvente',
      'Finalmente você me desbloqueou no Maktub Gold! ✨',
      'true',
    ],
  ];

  const escapeCell = (cell: string) =>
    `"${cell.replace(/"/g, '""')}"`;

  return [
    headers.join(','),
    ...sampleRows.map((r) => r.map(escapeCell).join(',')),
  ].join('\n');
}
