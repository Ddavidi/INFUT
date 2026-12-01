// Pelada Config Modal (Gear Button) — Game rules, queue rotation, draw setup & pelada details
import React, { useState, useEffect } from 'react';
import {
  Modal,
  View,
  Text,
  ScrollView,
  StyleSheet,
  TouchableOpacity,
  Switch,
  TextInput,
} from 'react-native';
import { Input } from '../ui/Input';
import { Button } from '../ui/Button';
import { Ionicons } from '@expo/vector-icons';
import { setTeamPhoto, updatePelada, updatePeladaGameConfig } from '../../services/peladaService';
import { TeamBadge } from './TeamBadge';
import { useEscapeKey } from '../../hooks/useEscapeKey';
import { getTeamColor, TEAM_COLOR_OPTIONS, needsOutline } from '../../utils/teamColors';
import { pickSquarePhoto } from '../../utils/imagePicker';
import { Pelada, PeladaDrawMode, PeladaGameMode } from '../../types';
import { colors, fonts, spacing, borderRadius, layout, shadows, themed } from '../../constants/theme';
import { showMessage } from '../../utils/alerts';
import {
  DURATION_PRESETS,
  calculateEndTimeText,
  parseDurationHours,
} from '../../utils/dateTime';
import { PriceFields, PriceFieldsValue, priceFieldsFromPelada, priceFieldsToPayload, EMPTY_PRICES } from './PriceFields';
import {
  formatDateBR,
  formatTimeHHMM,
  isValidHttpUrl,
  maskInteger,
  parseDateTimeBR,
  parseIntOrNull,
} from '../../utils/masks';

export type ConfigModalTab = 'rules' | 'details';

interface PeladaConfigModalProps {
  visible: boolean;
  pelada: Pelada;
  initialTab?: ConfigModalTab;
  onClose: () => void;
  onSaved: (updated: Pelada) => void;
}

const MATCH_TIME_PRESETS = [7, 10, 12, 15];
const PLAYERS_PER_TEAM_PRESETS = [4, 5, 6, 7];
const FIXED_TEAMS_COUNTS = [2, 3, 4, 5, 6];
const TEAM_PRESET_NAMES = [
  'Time Amarelo',
  'Time Azul',
  'Time Vermelho',
  'Time Verde',
  'Time Preto',
  'Time Branco',
];

export function PeladaConfigModal({
  visible,
  pelada,
  initialTab = 'rules',
  onClose,
  onSaved,
}: PeladaConfigModalProps) {
  const isOrganizer = pelada.myRole === 'ORGANIZER';
  const [activeTab, setActiveTab] = useState<ConfigModalTab>(initialTab);
  const [saving, setSaving] = useState(false);
  useEscapeKey(visible, onClose);

  // Tab 1: Game rules & Draw config
  const [matchDurationMinutes, setMatchDurationMinutes] = useState('10');
  const [playersPerTeam, setPlayersPerTeam] = useState('5');
  const [gameMode, setGameMode] = useState<PeladaGameMode>('WINNER_STAYS_QUEUE');
  const [drawMode, setDrawMode] = useState<PeladaDrawMode>('POSITION');
  const [fixedTeamsCount, setFixedTeamsCount] = useState(3);
  const [maxConsecutiveWins, setMaxConsecutiveWins] = useState<number>(0);
  const [teamColorList, setTeamColorList] = useState<string[]>([]);
  const [teamPhotoMap, setTeamPhotoMap] = useState<Record<string, string>>({});
  const [photoBusyIdx, setPhotoBusyIdx] = useState<number | null>(null);
  const [teamNames, setTeamNames] = useState<string[]>([
    'Time Amarelo',
    'Time Azul',
    'Time Vermelho',
  ]);

  // Tab 2: Pelada info & Finance
  const [title, setTitle] = useState('');
  const [date, setDate] = useState('');
  const [time, setTime] = useState('');
  const [durationHours, setDurationHours] = useState('2');
  const [location, setLocation] = useState('');
  const [locationAddress, setLocationAddress] = useState('');
  const [whatsappGroupUrl, setWhatsappGroupUrl] = useState('');
  const [prices, setPrices] = useState<PriceFieldsValue>(EMPTY_PRICES);
  const [maxPlayers, setMaxPlayers] = useState('');
  const [mensalistasLimitMode, setMensalistasLimitMode] = useState<'AUTO' | 'MANUAL'>('MANUAL');
  const [maxMensalistas, setMaxMensalistas] = useState('');
  const [cancelDeadlineHours, setCancelDeadlineHours] = useState('4');
  const [pixKey, setPixKey] = useState('');
  const [isPublic, setIsPublic] = useState(true);
  const [recurrenceFreq, setRecurrenceFreq] = useState<'NONE' | '1X_WEEK' | '2X_WEEK'>('1X_WEEK');
  const [selectedRecurrenceDays, setSelectedRecurrenceDays] = useState<string[]>(['QUI']);

  useEffect(() => {
    if (!visible || !pelada) return;
    setActiveTab(initialTab);

    const cfg = pelada.gameConfig || {
      matchDurationMinutes: 10,
      playersPerTeam: pelada.playersPerTeam || 5,
      gameMode: 'WINNER_STAYS_QUEUE' as PeladaGameMode,
      drawMode: 'POSITION' as PeladaDrawMode,
      fixedTeamsCount: 3,
      teamNames: ['Time Amarelo', 'Time Azul', 'Time Vermelho'],
    };

    setMatchDurationMinutes(String(cfg.matchDurationMinutes || 10));
    setPlayersPerTeam(String(cfg.playersPerTeam || pelada.playersPerTeam || 5));
    setGameMode(cfg.gameMode || 'WINNER_STAYS_QUEUE');
    setDrawMode(cfg.drawMode || 'POSITION');
    setFixedTeamsCount(cfg.fixedTeamsCount || 3);
    setMaxConsecutiveWins(cfg.maxConsecutiveWins || 0);
    const initialNames =
      cfg.teamNames && cfg.teamNames.length >= 2
        ? [...cfg.teamNames]
        : ['Time Amarelo', 'Time Azul', 'Time Vermelho'];
    setTeamNames(initialNames);
    setTeamColorList(initialNames.map((n) => getTeamColor(pelada.gameConfig, n)));
    setTeamPhotoMap({ ...(pelada.gameConfig?.teamPhotos || {}) });

    const d = new Date(pelada.dateTime);
    setTitle(pelada.title);
    setDate(formatDateBR(d));
    setTime(formatTimeHHMM(d));
    setDurationHours(String(pelada.durationHours ?? 2));
    setLocation(pelada.location || '');
    setLocationAddress(pelada.locationAddress || '');
    setWhatsappGroupUrl(pelada.whatsappGroupUrl || '');
    setPrices(priceFieldsFromPelada(pelada));
    setMaxPlayers(pelada.maxPlayers != null ? String(pelada.maxPlayers) : '');
    const initialMode: 'AUTO' | 'MANUAL' =
      pelada.mensalistasLimitMode === 'AUTO' || cfg.mensalistasLimitMode === 'AUTO'
        ? 'AUTO'
        : 'MANUAL';
    setMensalistasLimitMode(initialMode);
    const initialMaxMens = pelada.configuredMaxMensalistas ?? cfg.maxMensalistas ?? 0;
    setMaxMensalistas(initialMaxMens > 0 ? String(initialMaxMens) : '');
    setCancelDeadlineHours(String(pelada.cancelDeadlineHours ?? 4));
    setPixKey(pelada.pixKey || '');
    setIsPublic(pelada.isPublic);

    if (!pelada.isRecurring) {
      setRecurrenceFreq('NONE');
    } else if (pelada.recurrenceDays && pelada.recurrenceDays.includes(',')) {
      setRecurrenceFreq('2X_WEEK');
      setSelectedRecurrenceDays(pelada.recurrenceDays.split(','));
    } else {
      setRecurrenceFreq('1X_WEEK');
      setSelectedRecurrenceDays(pelada.recurrenceDay ? [pelada.recurrenceDay] : ['QUI']);
    }
    // Inicializa o formulario so ao abrir: atualizacoes em tempo real da pelada
    // (outra pessoa confirmando presenca, por ex.) nao apagam o que esta sendo editado.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible, pelada?.id, initialTab]);

  const displayedTeamCount = gameMode === 'WINNER_STAYS_QUEUE' ? 2 : fixedTeamsCount;

  function ensureTeamNamesLength(count: number, current: string[]): string[] {
    const next = [...current];
    while (next.length < count) {
      const candidate =
        TEAM_PRESET_NAMES.find((p) => !next.includes(p)) || `Time ${next.length + 1}`;
      next.push(candidate);
    }
    return next.slice(0, Math.max(count, 2));
  }

  function handleSelectFixedCount(count: number) {
    setFixedTeamsCount(count);
    setTeamNames((prev) => ensureTeamNamesLength(count, prev));
  }

  function colorAt(idx: number, name: string): string {
    return teamColorList[idx] || getTeamColor(pelada.gameConfig, name);
  }

  function setColorAt(idx: number, hex: string) {
    setTeamColorList((prev) => {
      const next = [...prev];
      while (next.length <= idx) next.push('');
      next[idx] = hex;
      return next;
    });
  }

  async function handlePickTeamPhoto(idx: number, name: string) {
    const teamName = name.trim() || `Time ${idx + 1}`;
    const dataUrl = await pickSquarePhoto(256);
    if (!dataUrl) return;
    setPhotoBusyIdx(idx);
    try {
      const updated = await setTeamPhoto(pelada.id, teamName, dataUrl);
      setTeamPhotoMap((prev) => ({ ...prev, [teamName]: dataUrl }));
      onSaved(updated);
    } catch (error: any) {
      showMessage('Erro', error.response?.data?.error || 'Não foi possível salvar a foto do time.');
    } finally {
      setPhotoBusyIdx(null);
    }
  }

  async function handleRemoveTeamPhoto(idx: number, name: string) {
    const teamName = name.trim() || `Time ${idx + 1}`;
    if (!teamPhotoMap[teamName]) return;
    setPhotoBusyIdx(idx);
    try {
      const updated = await setTeamPhoto(pelada.id, teamName, null);
      setTeamPhotoMap((prev) => {
        const next = { ...prev };
        delete next[teamName];
        return next;
      });
      onSaved(updated);
    } catch (error: any) {
      showMessage('Erro', error.response?.data?.error || 'Não foi possível remover a foto.');
    } finally {
      setPhotoBusyIdx(null);
    }
  }

  async function handleSaveRules() {
    const parsedMinutes = Math.max(1, Math.min(120, parseInt(matchDurationMinutes, 10) || 10));
    const parsedPerTeam = Math.max(1, Math.min(20, parseInt(playersPerTeam, 10) || 5));
    const finalNames = ensureTeamNamesLength(displayedTeamCount, teamNames).map(
      (n, idx) => n.trim() || `Time ${idx + 1}`
    );

    setSaving(true);
    try {
      const updated = await updatePeladaGameConfig(pelada.id, {
        matchDurationMinutes: parsedMinutes,
        playersPerTeam: parsedPerTeam,
        gameMode,
        drawMode,
        fixedTeamsCount: gameMode === 'FIXED_TEAMS' ? fixedTeamsCount : 2,
        teamNames: finalNames,
        maxConsecutiveWins,
        teamColors: Object.fromEntries(
          finalNames.map((n, idx) => [n, teamColorList[idx] || getTeamColor(pelada.gameConfig, n)])
        ),
      });
      onSaved(updated);
      onClose();
      showMessage('Regras salvas', 'As configurações de jogo e sorteio ficarão salvas para esta e as próximas peladas.');
    } catch (error: any) {
      showMessage('Erro', error.response?.data?.error || 'Não foi possível salvar as regras.');
    } finally {
      setSaving(false);
    }
  }

  async function handleSaveDetails() {
    if (!title.trim() || !location.trim() || !date || !time) {
      showMessage('Campos obrigatórios', 'Preencha título, data, horário e local.');
      return;
    }

    const dateTime = parseDateTimeBR(date, time);
    if (!dateTime) {
      showMessage('Data inválida', 'Confira a data (DD/MM/AAAA) e o horário (HH:MM).');
      return;
    }
    if (whatsappGroupUrl.trim() && !isValidHttpUrl(whatsappGroupUrl)) {
      showMessage('Link inválido', 'O link do grupo deve começar com https://');
      return;
    }
    const max = parseIntOrNull(maxPlayers);
    if (max !== null && max < 2) {
      showMessage('Total de vagas', 'O mínimo é 2 pessoas na pelada.');
      return;
    }
    const maxMens = parseIntOrNull(maxMensalistas) ?? 0;

    const parsedDuration = parseDurationHours(durationHours);

    setSaving(true);
    try {
      const updated = await updatePelada(pelada.id, {
        title: title.trim(),
        dateTime: dateTime.toISOString(),
        durationHours: parsedDuration,
        location: location.trim(),
        locationAddress: locationAddress.trim() || null,
        whatsappGroupUrl: whatsappGroupUrl.trim() || null,
        ...priceFieldsToPayload(prices),
        maxPlayers: max,
        maxMensalistas: mensalistasLimitMode === 'MANUAL' ? maxMens : 0,
        mensalistasLimitMode,
        playersPerTeam: Math.max(1, Math.min(20, parseIntOrNull(playersPerTeam) ?? 5)),
        cancelDeadlineHours: Math.min(72, parseIntOrNull(cancelDeadlineHours) ?? 4),
        pixKey: pixKey.trim() || null,
        isPublic,
        isRecurring: recurrenceFreq !== 'NONE',
        recurrenceDay: recurrenceFreq !== 'NONE' ? selectedRecurrenceDays[0] || 'QUI' : null,
        recurrenceDays:
          recurrenceFreq === '2X_WEEK'
            ? selectedRecurrenceDays.join(',')
            : recurrenceFreq === '1X_WEEK'
            ? selectedRecurrenceDays[0] || 'QUI'
            : null,
      });
      onSaved(updated);
      onClose();
      showMessage('Dados salvos', 'Informações da pelada atualizadas.');
    } catch (error: any) {
      showMessage('Erro', error.response?.data?.error || 'Erro ao atualizar dados da pelada.');
    } finally {
      setSaving(false);
    }
  }

  const visibleNames = ensureTeamNamesLength(displayedTeamCount, teamNames);

  return (
    <Modal visible={visible} animationType="slide" transparent onRequestClose={onClose}>
      <View style={styles.overlay}>
        <View style={styles.card}>
          <View style={styles.header}>
            <View style={{ flex: 1 }}>
              <Text style={styles.eyebrow}>CONFIGURAÇÕES DA PELADA</Text>
              <Text style={styles.title} numberOfLines={1}>
                {pelada.title}
              </Text>
            </View>
            <TouchableOpacity
              onPress={onClose}
              style={styles.closeBtnBox}
              accessibilityRole="button"
              accessibilityLabel="Fechar configurações"
            >
              <Ionicons name="close" size={18} color={colors.textSecondary} />
            </TouchableOpacity>
          </View>

          <View style={styles.tabBar}>
            <TouchableOpacity
              style={[styles.tabItem, activeTab === 'rules' && styles.tabItemActive]}
              onPress={() => setActiveTab('rules')}
              accessibilityRole="tab"
              accessibilityState={{ selected: activeTab === 'rules' }}
            >
              <Text style={[styles.tabText, activeTab === 'rules' && styles.tabTextActive]}>
                Regras e Sorteio
              </Text>
            </TouchableOpacity>
            {isOrganizer && (
              <TouchableOpacity
                style={[styles.tabItem, activeTab === 'details' && styles.tabItemActive]}
                onPress={() => setActiveTab('details')}
                accessibilityRole="tab"
                accessibilityState={{ selected: activeTab === 'details' }}
              >
                <Text style={[styles.tabText, activeTab === 'details' && styles.tabTextActive]}>
                  Dados e Caixa
                </Text>
              </TouchableOpacity>
            )}
          </View>

          <ScrollView showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">
            {activeTab === 'rules' ? (
              <View style={styles.sectionStack}>
                {/* Match Time */}
                <View style={styles.block}>
                  <Text style={styles.blockTitle}>Tempo de cada partida (minutos)</Text>
                  <View style={styles.pillsRow}>
                    {MATCH_TIME_PRESETS.map((mins) => {
                      const active = parseInt(matchDurationMinutes, 10) === mins;
                      return (
                        <TouchableOpacity
                          key={mins}
                          style={[styles.pillChip, active && styles.pillChipActive]}
                          onPress={() => setMatchDurationMinutes(String(mins))}
                        >
                          <Text style={[styles.pillText, active && styles.pillTextActive]}>
                            {mins} min
                          </Text>
                        </TouchableOpacity>
                      );
                    })}
                    <TextInput
                      style={styles.inlineNumInput}
                      value={matchDurationMinutes}
                      onChangeText={(v) => setMatchDurationMinutes(maskInteger(v, 3))}
                      maxLength={3}
                      keyboardType="number-pad"
                      placeholder="10"
                      placeholderTextColor={colors.textMuted}
                      accessibilityLabel="Duração customizada da partida em minutos"
                    />
                  </View>
                </View>

                {/* Players per team */}
                <View style={styles.block}>
                  <Text style={styles.blockTitle}>Jogadores de linha por time (+ 1 goleiro)</Text>
                  <View style={styles.pillsRow}>
                    {PLAYERS_PER_TEAM_PRESETS.map((qty) => {
                      const active = parseInt(playersPerTeam, 10) === qty;
                      return (
                        <TouchableOpacity
                          key={qty}
                          style={[styles.pillChip, active && styles.pillChipActive]}
                          onPress={() => setPlayersPerTeam(String(qty))}
                        >
                          <Text style={[styles.pillText, active && styles.pillTextActive]}>
                            {qty} na linha
                          </Text>
                        </TouchableOpacity>
                      );
                    })}
                    <TextInput
                      style={styles.inlineNumInput}
                      value={playersPerTeam}
                      onChangeText={(v) => setPlayersPerTeam(maskInteger(v, 2))}
                      maxLength={2}
                      keyboardType="number-pad"
                      placeholder="5"
                      placeholderTextColor={colors.textMuted}
                      accessibilityLabel="Quantidade customizada de linha por time"
                    />
                  </View>
                </View>

                {/* Game mode (Queue vs Fixed Teams) */}
                <View style={styles.block}>
                  <Text style={styles.blockTitle}>Dinâmica dos times</Text>
                  <TouchableOpacity
                    style={[
                      styles.radioCard,
                      gameMode === 'WINNER_STAYS_QUEUE' && styles.radioCardActive,
                    ]}
                    onPress={() => setGameMode('WINNER_STAYS_QUEUE')}
                    accessibilityRole="radio"
                    accessibilityState={{ selected: gameMode === 'WINNER_STAYS_QUEUE' }}
                  >
                    <Text
                      style={[
                        styles.radioTitle,
                        gameMode === 'WINNER_STAYS_QUEUE' && { color: colors.primary },
                      ]}
                    >
                      2 Times + Fila de Próximos (Quem perde sai)
                    </Text>
                    <Text style={styles.radioDesc}>
                      Jogam 2 times. Ao encerrar a partida, entra quem aguarda na fila garantida. Se
                      faltarem vagas para completar o time, o sistema sorteia aleatoriamente do time
                      que perdeu anteriormente e garante os restantes na próxima.
                    </Text>
                  </TouchableOpacity>

                  <TouchableOpacity
                    style={[
                      styles.radioCard,
                      gameMode === 'FIXED_TEAMS' && styles.radioCardActive,
                    ]}
                    onPress={() => setGameMode('FIXED_TEAMS')}
                    accessibilityRole="radio"
                    accessibilityState={{ selected: gameMode === 'FIXED_TEAMS' }}
                  >
                    <Text
                      style={[
                        styles.radioTitle,
                        gameMode === 'FIXED_TEAMS' && { color: colors.primary },
                      ]}
                    >
                      Times Fixos até o Final
                    </Text>
                    <Text style={styles.radioDesc}>
                      Sorteia os times completos no início e mantém as escalações fixas durante todo
                      o jogo (ex.: 3 times).
                    </Text>
                  </TouchableOpacity>

                  {gameMode === 'FIXED_TEAMS' && (
                    <View style={{ marginTop: spacing.xs }}>
                      <Text style={styles.subLabel}>Quantidade de times fixos:</Text>
                      <View style={styles.pillsRow}>
                        {FIXED_TEAMS_COUNTS.map((cnt) => {
                          const active = fixedTeamsCount === cnt;
                          return (
                            <TouchableOpacity
                              key={cnt}
                              style={[styles.pillChip, active && styles.pillChipActive]}
                              onPress={() => handleSelectFixedCount(cnt)}
                            >
                              <Text style={[styles.pillText, active && styles.pillTextActive]}>
                                {cnt} times
                              </Text>
                            </TouchableOpacity>
                          );
                        })}
                      </View>
                    </View>
                  )}
                </View>

                {/* Consecutive win limit */}
                <View style={styles.block}>
                  <Text style={styles.blockTitle}>Limite de vitórias seguidas por time</Text>
                  <Text style={styles.radioDesc}>
                    Evita que o mesmo time domine a quadra a pelada inteira. Ao atingir o limite, o vencedor roda para a fila e dá lugar aos próximos.
                  </Text>
                  <View style={styles.pillsRow}>
                    {[
                      { val: 0, label: 'Sem limite' },
                      { val: 2, label: '2 vitórias' },
                      { val: 3, label: '3 vitórias' },
                      { val: 4, label: '4 vitórias' },
                      { val: 5, label: '5 vitórias' },
                    ].map((opt) => {
                      const active = maxConsecutiveWins === opt.val;
                      return (
                        <TouchableOpacity
                          key={opt.val}
                          style={[styles.pillChip, active && styles.pillChipActive]}
                          onPress={() => setMaxConsecutiveWins(opt.val)}
                        >
                          <Text style={[styles.pillText, active && styles.pillTextActive]}>
                            {opt.label}
                          </Text>
                        </TouchableOpacity>
                      );
                    })}
                  </View>
                </View>

                {/* Draw mode */}
                <View style={styles.block}>
                  <Text style={styles.blockTitle}>Critério do sorteio inicial</Text>
                  <View style={styles.pillsRow}>
                    {(
                      [
                        { key: 'BALANCED', label: 'Equilibrado' },
                        { key: 'POSITION', label: 'Por Posição' },
                        { key: 'RANDOM', label: 'Aleatório' },
                        { key: 'MANUAL', label: 'Manual' },
                      ] as { key: PeladaDrawMode; label: string }[]
                    ).map((opt) => {
                      const active = drawMode === opt.key;
                      return (
                        <TouchableOpacity
                          key={opt.key}
                          style={[styles.pillChip, active && styles.pillChipActive]}
                          onPress={() => setDrawMode(opt.key)}
                        >
                          <Text style={[styles.pillText, active && styles.pillTextActive]}>
                            {opt.label}
                          </Text>
                        </TouchableOpacity>
                      );
                    })}
                  </View>
                  {drawMode === 'BALANCED' ? (
                    <Text style={styles.blockSubtitle}>
                      Monta times com nível parecido usando gols, assistências, vitórias e MVPs nesta pelada. Dê estrelas aos jogadores em Membros para ajustar.
                    </Text>
                  ) : null}
                </View>

                {/* Team Names */}
                <View style={styles.block}>
                  <Text style={styles.blockTitle}>Times: nome, cor e escudo</Text>
                  <Text style={styles.blockSubtitle}>
                    A cor aparece no placar e nos jogadores em campo. Toque no escudo para colocar uma foto; segure para remover.
                  </Text>
                  {visibleNames.map((tName, idx) => (
                    <View key={idx} style={styles.teamEditor}>
                    <View style={styles.teamNameRow}>
                      <TouchableOpacity
                        onPress={() => handlePickTeamPhoto(idx, tName)}
                        onLongPress={() => handleRemoveTeamPhoto(idx, tName)}
                        disabled={photoBusyIdx !== null}
                        accessibilityRole="button"
                        accessibilityLabel={`Escolher foto do ${tName || `time ${idx + 1}`}`}
                        accessibilityHint="Segure para remover a foto"
                        style={{ opacity: photoBusyIdx === idx ? 0.5 : 1 }}
                      >
                        <TeamBadge
                          name={tName || `Time ${idx + 1}`}
                          color={colorAt(idx, tName)}
                          photoUrl={teamPhotoMap[tName.trim()]}
                          size={44}
                        />
                        <View style={styles.badgeCamera}>
                          <Ionicons name="camera" size={11} color={colors.textPrimary} />
                        </View>
                      </TouchableOpacity>
                      <TextInput
                        style={styles.teamNameInput}
                        value={tName}
                        onChangeText={(txt) =>
                          setTeamNames((prev) => {
                            const next = ensureTeamNamesLength(displayedTeamCount, prev);
                            next[idx] = txt;
                            return next;
                          })
                        }
                        placeholder={`Nome do Time ${idx + 1}`}
                        maxLength={30}
                        placeholderTextColor={colors.textMuted}
                      />
                    </View>
                    <View style={styles.swatchRow} accessibilityRole="radiogroup" accessibilityLabel={`Cor do ${tName}`}>
                      {TEAM_COLOR_OPTIONS.map((opt) => {
                        const selected = colorAt(idx, tName).toLowerCase() === opt.hex.toLowerCase();
                        return (
                          <TouchableOpacity
                            key={opt.hex}
                            onPress={() => setColorAt(idx, opt.hex)}
                            style={[styles.swatchHit, selected && { borderColor: colors.textPrimary }]}
                            accessibilityRole="radio"
                            accessibilityState={{ checked: selected }}
                            accessibilityLabel={opt.label}
                          >
                            <View
                              style={[
                                styles.swatch,
                                { backgroundColor: opt.hex },
                                needsOutline(opt.hex) && { borderWidth: 1, borderColor: colors.borderStrong },
                              ]}
                            />
                          </TouchableOpacity>
                        );
                      })}
                    </View>
                    </View>
                  ))}
                </View>

                <Text style={styles.persistHint}>
                  Essas configurações ficam salvas automaticamente para as próximas edições semanais desta pelada.
                </Text>

                <Button
                  title="Salvar Regras da Pelada"
                  onPress={handleSaveRules}
                  loading={saving}
                  style={{ marginTop: spacing.xs }}
                />
              </View>
            ) : (
              <View>
                <Input label="Título *" value={title} onChangeText={setTitle} maxLength={60} />

                <View style={styles.row}>
                  <View style={styles.half}>
                    <Input label="Data" mask="date" value={date} onChangeText={setDate} />
                  </View>
                  <View style={styles.half}>
                    <Input label="Início" mask="time" value={time} onChangeText={setTime} />
                  </View>
                </View>

                <View style={styles.row}>
                  <View style={styles.half}>
                    <Input
                      label="Duração (horas)"
                      mask="decimal"
                      value={durationHours}
                      onChangeText={setDurationHours}
                    />
                  </View>
                </View>

                <View style={styles.pillsRow}>
                  {DURATION_PRESETS.map((h) => {
                    const selected = parseDurationHours(durationHours) === h;
                    return (
                      <TouchableOpacity
                        key={h}
                        style={[styles.pillChip, selected && styles.pillChipActive]}
                        onPress={() => setDurationHours(String(h))}
                      >
                        <Text style={[styles.pillText, selected && styles.pillTextActive]}>
                          {String(h).replace('.', ',')}h
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </View>

                {calculateEndTimeText(time, durationHours) ? (
                  <View style={styles.endTimeBanner}>
                    <Text style={styles.endTimeBannerText}>
                      Término calculado: {calculateEndTimeText(time, durationHours)}
                    </Text>
                  </View>
                ) : null}

                {/* Recurrence Frequency */}
                <View style={[styles.block, { marginVertical: spacing.sm }]}>
                  <Text style={styles.blockTitle}>Frequência das Edições (Recorrência)</Text>
                  <Text style={styles.radioDesc}>
                    A pelada funciona como um grupo permanente. Defina com que frequência ocorrem as partidas:
                  </Text>
                  <View style={styles.pillsRow}>
                    {[
                      { key: '1X_WEEK', label: '1x por semana (Semanal)' },
                      { key: '2X_WEEK', label: '2x por semana' },
                      { key: 'NONE', label: 'Apenas esta data (Avulsa)' },
                    ].map((opt) => {
                      const active = recurrenceFreq === opt.key;
                      return (
                        <TouchableOpacity
                          key={opt.key}
                          style={[styles.pillChip, active && styles.pillChipActive]}
                          onPress={() => setRecurrenceFreq(opt.key as any)}
                        >
                          <Text style={[styles.pillText, active && styles.pillTextActive]}>
                            {opt.label}
                          </Text>
                        </TouchableOpacity>
                      );
                    })}
                  </View>

                  {recurrenceFreq !== 'NONE' && (
                    <View style={{ marginTop: spacing.xs }}>
                      <Text style={styles.subLabel}>
                        {recurrenceFreq === '2X_WEEK'
                          ? 'Selecione os 2 dias da semana:'
                          : 'Dia da semana em que ocorre:'}
                      </Text>
                      <View style={styles.pillsRow}>
                        {[
                          { key: 'SEG', label: 'Seg' },
                          { key: 'TER', label: 'Ter' },
                          { key: 'QUA', label: 'Qua' },
                          { key: 'QUI', label: 'Qui' },
                          { key: 'SEX', label: 'Sex' },
                          { key: 'SAB', label: 'Sáb' },
                          { key: 'DOM', label: 'Dom' },
                        ].map((day) => {
                          const isSelected = selectedRecurrenceDays.includes(day.key);
                          return (
                            <TouchableOpacity
                              key={day.key}
                              style={[
                                styles.pillChip,
                                isSelected && styles.pillChipActive,
                                { minWidth: 44, paddingHorizontal: 12 },
                              ]}
                              onPress={() => {
                                if (recurrenceFreq === '2X_WEEK') {
                                  if (isSelected) {
                                    if (selectedRecurrenceDays.length > 1) {
                                      setSelectedRecurrenceDays(
                                        selectedRecurrenceDays.filter((d) => d !== day.key)
                                      );
                                    }
                                  } else {
                                    if (selectedRecurrenceDays.length >= 2) {
                                      setSelectedRecurrenceDays([
                                        selectedRecurrenceDays[1],
                                        day.key,
                                      ]);
                                    } else {
                                      setSelectedRecurrenceDays([
                                        ...selectedRecurrenceDays,
                                        day.key,
                                      ]);
                                    }
                                  }
                                } else {
                                  setSelectedRecurrenceDays([day.key]);
                                }
                              }}
                            >
                              <Text style={[styles.pillText, isSelected && styles.pillTextActive]}>
                                {day.label}
                              </Text>
                            </TouchableOpacity>
                          );
                        })}
                      </View>
                    </View>
                  )}
                </View>

                <Input label="Local *" value={location} onChangeText={setLocation} />
                <Input label="Endereço" value={locationAddress} onChangeText={setLocationAddress} />

                <PriceFields value={prices} onChange={setPrices} />

                <View style={styles.row}>
                  <View style={styles.half}>
                    <Input
                      label="Total de vagas"
                      placeholder="Ex: 22"
                      mask="integer"
                      maxLength={2}
                      value={maxPlayers}
                      onChangeText={setMaxPlayers}
                    />
                  </View>
                  <View style={styles.half}>
                    <Input
                      label="Prazo desist. (h)"
                      mask="integer"
                      maxLength={2}
                      value={cancelDeadlineHours}
                      onChangeText={setCancelDeadlineHours}
                    />
                  </View>
                </View>

                <View style={styles.block}>
                  <Text style={styles.blockTitle}>Reserva de vagas para mensalistas</Text>
                  <Text style={styles.persistHint}>
                    Escolha se a quantidade de mensalistas segue automaticamente a lista do grupo ou se você define um número fixo.
                  </Text>
                  <View style={styles.pillsRow}>
                    <TouchableOpacity
                      style={[
                        styles.pillChip,
                        mensalistasLimitMode === 'AUTO' && styles.pillChipActive,
                      ]}
                      onPress={() => setMensalistasLimitMode('AUTO')}
                      accessibilityRole="radio"
                      accessibilityState={{ selected: mensalistasLimitMode === 'AUTO' }}
                    >
                      <Text
                        style={[
                          styles.pillText,
                          mensalistasLimitMode === 'AUTO' && styles.pillTextActive,
                        ]}
                      >
                        Seguir lista ({pelada.totalMensalistasCount ?? 0})
                      </Text>
                    </TouchableOpacity>
                    <TouchableOpacity
                      style={[
                        styles.pillChip,
                        mensalistasLimitMode === 'MANUAL' && styles.pillChipActive,
                      ]}
                      onPress={() => setMensalistasLimitMode('MANUAL')}
                      accessibilityRole="radio"
                      accessibilityState={{ selected: mensalistasLimitMode === 'MANUAL' }}
                    >
                      <Text
                        style={[
                          styles.pillText,
                          mensalistasLimitMode === 'MANUAL' && styles.pillTextActive,
                        ]}
                      >
                        Definir manualmente
                      </Text>
                    </TouchableOpacity>
                  </View>

                  {mensalistasLimitMode === 'MANUAL' && (
                    <View style={{ marginTop: spacing.xs }}>
                      <Input
                        label="Quantidade de mensalistas"
                        placeholder="Ex: 18 (0 = sem reserva)"
                        mask="integer"
                        maxLength={2}
                        value={maxMensalistas}
                        onChangeText={setMaxMensalistas}
                      />
                    </View>
                  )}

                  {(() => {
                    const mp = parseIntOrNull(maxPlayers) ?? 0;
                    const mm =
                      mensalistasLimitMode === 'AUTO'
                        ? pelada.totalMensalistasCount ?? 0
                        : parseIntOrNull(maxMensalistas) ?? 0;
                    if (mm > 0) {
                      const avulsosInit = mp > 0 ? Math.max(0, mp - mm) : null;
                      return (
                        <View style={styles.quotaHintBox}>
                          <Ionicons name="shield-checkmark-outline" size={16} color={colors.primary} />
                          <Text style={styles.quotaHintText}>
                            {avulsosInit !== null && avulsosInit === 0
                              ? `Pelada com prioridade total para mensalistas (${mm} para ${mp} vagas). A ordem é por quem confirmar primeiro; excedentes vão para a lista de espera.`
                              : avulsosInit !== null
                              ? `Prioridade ativa: ${mm} vaga${mm === 1 ? '' : 's'} reservada${mm === 1 ? '' : 's'} para mensalistas e ${avulsosInit} vaga${avulsosInit === 1 ? '' : 's'} inicial${avulsosInit === 1 ? '' : 'is'} para avulsos. Novas vagas abrem se um mensalista marcar "Não vou".`
                              : `Reserva de ${mm} mensalistas ativa. Defina "Total de vagas" para limitar automaticamente os avulsos.`}
                          </Text>
                        </View>
                      );
                    }
                    return null;
                  })()}
                </View>

                <Input
                  label="Chave Pix"
                  value={pixKey}
                  onChangeText={setPixKey}
                  autoCapitalize="none"
                  autoCorrect={false}
                  maxLength={77}
                />
                <Input
                  label="Link do Grupo WhatsApp"
                  placeholder="https://chat.whatsapp.com/..."
                  value={whatsappGroupUrl}
                  onChangeText={(v) => setWhatsappGroupUrl(v.trim())}
                  autoCapitalize="none"
                  autoCorrect={false}
                  keyboardType="url"
                  error={
                    whatsappGroupUrl && !isValidHttpUrl(whatsappGroupUrl)
                      ? 'O link deve começar com https://'
                      : undefined
                  }
                />

                <View style={styles.switchRow}>
                  <Text style={styles.switchLabel}>Pelada pública (aba Explorar)</Text>
                  <Switch
                    value={isPublic}
                    onValueChange={setIsPublic}
                    trackColor={{ false: colors.border, true: colors.primaryDark }}
                    thumbColor={isPublic ? colors.primary : colors.textMuted}
                  />
                </View>

                <Button
                  title="Salvar Dados e Caixa"
                  onPress={handleSaveDetails}
                  loading={saving}
                  style={{ marginTop: spacing.sm }}
                />
              </View>
            )}
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}

const styles = themed(() => StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: colors.overlay,
    justifyContent: 'center',
    padding: spacing.md,
  },
  card: {
    width: '100%',
    maxWidth: layout.maxWidth,
    alignSelf: 'center',
    backgroundColor: colors.surface,
    borderRadius: borderRadius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.lg,
    maxHeight: '90%',
    overflow: 'hidden',
    ...shadows.card,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: spacing.md,
    gap: spacing.sm,
  },
  eyebrow: {
    color: colors.textMuted,
    fontSize: fonts.sizes.xs,
    fontWeight: '800',
    letterSpacing: 0.8,
  },
  title: {
    color: colors.textPrimary,
    fontSize: fonts.sizes.xl,
    fontWeight: '800',
    marginTop: 2,
  },
  closeBtnBox: {
    width: 44,
    height: 44,
    borderRadius: borderRadius.sm,
    backgroundColor: colors.surfaceLight,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  closeBtn: { color: colors.textSecondary, fontSize: fonts.sizes.lg, fontWeight: '700' },
  tabBar: {
    flexDirection: 'row',
    backgroundColor: colors.background,
    borderRadius: borderRadius.md,
    padding: 4,
    borderWidth: 1,
    borderColor: colors.border,
    marginBottom: spacing.md,
    gap: 4,
  },
  tabItem: {
    flex: 1,
    minHeight: 40,
    borderRadius: borderRadius.sm,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tabItemActive: {
    backgroundColor: colors.surfaceElevated,
    borderWidth: 1,
    borderColor: colors.borderStrong,
  },
  tabText: {
    color: colors.textMuted,
    fontSize: fonts.sizes.xs,
    fontWeight: '700',
  },
  tabTextActive: {
    color: colors.textPrimary,
    fontWeight: '800',
  },
  sectionStack: {
    gap: spacing.md,
    paddingBottom: spacing.sm,
  },
  block: {
    backgroundColor: colors.card,
    borderRadius: borderRadius.md,
    borderWidth: 1,
    borderColor: colors.borderLight,
    padding: spacing.md,
    gap: spacing.sm,
  },
  blockTitle: {
    color: colors.textPrimary,
    fontSize: fonts.sizes.sm,
    fontWeight: '700',
  },
  subLabel: {
    color: colors.textSecondary,
    fontSize: fonts.sizes.xs,
    fontWeight: '600',
    marginBottom: spacing.xs,
  },
  pillsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.xs + 2,
    alignItems: 'center',
  },
  pillChip: {
    borderWidth: 1,
    borderColor: colors.borderStrong,
    backgroundColor: colors.surfaceLight,
    borderRadius: borderRadius.sm,
    paddingHorizontal: spacing.sm + 4,
    minHeight: 40,
    justifyContent: 'center',
    alignItems: 'center',
  },
  pillChipActive: {
    borderColor: colors.primary,
    backgroundColor: colors.primarySoft,
  },
  pillText: {
    color: colors.textSecondary,
    fontSize: fonts.sizes.xs,
    fontWeight: '700',
  },
  pillTextActive: {
    color: colors.primary,
    fontWeight: '800',
  },
  inlineNumInput: {
    width: 64,
    minHeight: 40,
    backgroundColor: colors.background,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    borderRadius: borderRadius.sm,
    paddingHorizontal: spacing.sm,
    color: colors.textPrimary,
    fontSize: fonts.sizes.sm,
    fontWeight: '700',
    textAlign: 'center',
  },
  radioCard: {
    backgroundColor: colors.surfaceLight,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: borderRadius.md,
    padding: spacing.md,
    gap: 4,
  },
  radioCardActive: {
    borderColor: colors.primary,
    backgroundColor: colors.primarySoft,
  },
  radioTitle: {
    color: colors.textPrimary,
    fontSize: fonts.sizes.sm,
    fontWeight: '800',
  },
  radioDesc: {
    color: colors.textSecondary,
    fontSize: fonts.sizes.xs,
    lineHeight: 18,
  },
  teamNameRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  teamEditor: {
    gap: spacing.sm,
    paddingVertical: spacing.sm,
    borderTopWidth: 1,
    borderTopColor: colors.borderLight,
  },
  blockSubtitle: {
    color: colors.textSecondary,
    fontSize: fonts.sizes.xs,
    lineHeight: 18,
    marginBottom: spacing.xs,
  },
  badgeCamera: {
    position: 'absolute',
    right: -4,
    bottom: -4,
    width: 20,
    height: 20,
    borderRadius: 10,
    backgroundColor: colors.surfaceElevated,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    alignItems: 'center',
    justifyContent: 'center',
  },
  swatchRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    paddingLeft: 52,
  },
  swatchHit: {
    width: 32,
    height: 32,
    borderRadius: 16,
    borderWidth: 2,
    borderColor: 'transparent',
    alignItems: 'center',
    justifyContent: 'center',
  },
  swatch: {
    width: 22,
    height: 22,
    borderRadius: 11,
  },
  teamIdx: {
    color: colors.textMuted,
    fontSize: fonts.sizes.xs,
    fontWeight: '800',
    width: 18,
  },
  teamNameInput: {
    flex: 1,
    minHeight: 42,
    backgroundColor: colors.background,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    borderRadius: borderRadius.sm,
    paddingHorizontal: spacing.sm + 4,
    color: colors.textPrimary,
    fontSize: fonts.sizes.sm,
    fontWeight: '700',
  },
  persistHint: {
    color: colors.textMuted,
    fontSize: fonts.sizes.xs,
    lineHeight: 18,
    textAlign: 'center',
  },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  half: { flex: 1, minWidth: 130 },
  switchRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: colors.surfaceLight,
    borderRadius: borderRadius.md,
    padding: spacing.md,
    marginBottom: spacing.sm,
    borderWidth: 1,
    borderColor: colors.border,
    minHeight: 52,
  },
  switchLabel: { color: colors.textPrimary, fontSize: fonts.sizes.sm, fontWeight: '600', flex: 1, paddingRight: spacing.sm },
  endTimeBanner: {
    backgroundColor: colors.surfaceLight,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    borderRadius: borderRadius.md,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    marginVertical: spacing.sm,
  },
  endTimeBannerText: {
    color: colors.info,
    fontSize: fonts.sizes.xs,
    fontWeight: '700',
  },
  quotaHintBox: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing.xs + 2,
    backgroundColor: colors.primarySoft,
    borderWidth: 1,
    borderColor: colors.primary,
    borderRadius: borderRadius.md,
    padding: spacing.sm + 2,
    marginBottom: spacing.sm,
  },
  quotaHintText: {
    flex: 1,
    color: colors.textPrimary,
    fontSize: fonts.sizes.xs,
    lineHeight: 18,
    fontWeight: '600',
  },
}));
