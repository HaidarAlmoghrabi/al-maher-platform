export type QuranReciter = { id: string; name: string; baseUrl: string };

export const QURAN_RECITERS: QuranReciter[] = [
  { id: "afs", name: "مشاري العفاسي", baseUrl: "https://server8.mp3quran.net/afs/" },
  { id: "husr", name: "محمود خليل الحصري", baseUrl: "https://server13.mp3quran.net/husr/" },
  { id: "minsh", name: "محمد صديق المنشاوي", baseUrl: "https://server10.mp3quran.net/minsh/" },
  { id: "basit", name: "عبد الباسط عبد الصمد", baseUrl: "https://server7.mp3quran.net/basit/" },
  { id: "maher", name: "ماهر المعيقلي", baseUrl: "https://server12.mp3quran.net/maher/" },
];

export function quranAudioUrl(reciter: QuranReciter, surah: number) {
  return `${reciter.baseUrl}${String(surah).padStart(3, "0")}.mp3`;
}

export function formatAudioDuration(seconds: number) {
  const totalSeconds = Math.max(0, Math.floor(seconds));
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const remainingSeconds = totalSeconds % 60;
  const clock = `${String(minutes).padStart(2, "0")}:${String(remainingSeconds).padStart(2, "0")}`;
  return hours ? `${hours}:${clock}` : clock;
}
