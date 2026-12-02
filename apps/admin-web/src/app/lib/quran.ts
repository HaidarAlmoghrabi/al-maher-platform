export type SurahMetadata = {
  number: number;
  arabicName: string;
  englishName: string;
  revelationType: "Meccan" | "Medinan";
  ayahCount: number;
};

export type QuranAyah = {
  number: number;
  numberInSurah: number;
  text: string;
};

export type QuranSurah = {
  number: number;
  name: string;
  englishName: string;
  ayahs: QuranAyah[];
};

export const QURAN_SURAHS: SurahMetadata[] = [
  [1,"الفاتحة","Al-Fatihah","Meccan",7],[2,"البقرة","Al-Baqarah","Medinan",286],[3,"آل عمران","Ali 'Imran","Medinan",200],[4,"النساء","An-Nisa","Medinan",176],[5,"المائدة","Al-Ma'idah","Medinan",120],[6,"الأنعام","Al-An'am","Meccan",165],[7,"الأعراف","Al-A'raf","Meccan",206],[8,"الأنفال","Al-Anfal","Medinan",75],[9,"التوبة","At-Tawbah","Medinan",129],[10,"يونس","Yunus","Meccan",109],[11,"هود","Hud","Meccan",123],[12,"يوسف","Yusuf","Meccan",111],[13,"الرعد","Ar-Ra'd","Medinan",43],[14,"إبراهيم","Ibrahim","Meccan",52],[15,"الحجر","Al-Hijr","Meccan",99],[16,"النحل","An-Nahl","Meccan",128],[17,"الإسراء","Al-Isra","Meccan",111],[18,"الكهف","Al-Kahf","Meccan",110],[19,"مريم","Maryam","Meccan",98],[20,"طه","Ta-Ha","Meccan",135],[21,"الأنبياء","Al-Anbiya","Meccan",112],[22,"الحج","Al-Hajj","Medinan",78],[23,"المؤمنون","Al-Mu'minun","Meccan",118],[24,"النور","An-Nur","Medinan",64],[25,"الفرقان","Al-Furqan","Meccan",77],[26,"الشعراء","Ash-Shu'ara","Meccan",227],[27,"النمل","An-Naml","Meccan",93],[28,"القصص","Al-Qasas","Meccan",88],[29,"العنكبوت","Al-Ankabut","Meccan",69],[30,"الروم","Ar-Rum","Meccan",60],[31,"لقمان","Luqman","Meccan",34],[32,"السجدة","As-Sajdah","Meccan",30],[33,"الأحزاب","Al-Ahzab","Medinan",73],[34,"سبأ","Saba","Meccan",54],[35,"فاطر","Fatir","Meccan",45],[36,"يس","Ya-Sin","Meccan",83],[37,"الصافات","As-Saffat","Meccan",182],[38,"ص","Sad","Meccan",88],[39,"الزمر","Az-Zumar","Meccan",75],[40,"غافر","Ghafir","Meccan",85],[41,"فصلت","Fussilat","Meccan",54],[42,"الشورى","Ash-Shuraa","Meccan",53],[43,"الزخرف","Az-Zukhruf","Meccan",89],[44,"الدخان","Ad-Dukhan","Meccan",59],[45,"الجاثية","Al-Jathiyah","Meccan",37],[46,"الأحقاف","Al-Ahqaf","Meccan",35],[47,"محمد","Muhammad","Medinan",38],[48,"الفتح","Al-Fath","Medinan",29],[49,"الحجرات","Al-Hujurat","Medinan",18],[50,"ق","Qaf","Meccan",45],[51,"الذاريات","Adh-Dhariyat","Meccan",60],[52,"الطور","At-Tur","Meccan",49],[53,"النجم","An-Najm","Meccan",62],[54,"القمر","Al-Qamar","Meccan",55],[55,"الرحمن","Ar-Rahman","Medinan",78],[56,"الواقعة","Al-Waqi'ah","Meccan",96],[57,"الحديد","Al-Hadid","Medinan",29],[58,"المجادلة","Al-Mujadilah","Medinan",22],[59,"الحشر","Al-Hashr","Medinan",24],[60,"الممتحنة","Al-Mumtahanah","Medinan",13],[61,"الصف","As-Saff","Medinan",14],[62,"الجمعة","Al-Jumu'ah","Medinan",11],[63,"المنافقون","Al-Munafiqun","Medinan",11],[64,"التغابن","At-Taghabun","Medinan",18],[65,"الطلاق","At-Talaq","Medinan",12],[66,"التحريم","At-Tahrim","Medinan",12],[67,"الملك","Al-Mulk","Meccan",30],[68,"القلم","Al-Qalam","Meccan",52],[69,"الحاقة","Al-Haqqah","Meccan",52],[70,"المعارج","Al-Ma'arij","Meccan",44],[71,"نوح","Nuh","Meccan",28],[72,"الجن","Al-Jinn","Meccan",28],[73,"المزمل","Al-Muzzammil","Meccan",20],[74,"المدثر","Al-Muddaththir","Meccan",56],[75,"القيامة","Al-Qiyamah","Meccan",40],[76,"الإنسان","Al-Insan","Medinan",31],[77,"المرسلات","Al-Mursalat","Meccan",50],[78,"النبأ","An-Naba","Meccan",40],[79,"النازعات","An-Nazi'at","Meccan",46],[80,"عبس","Abasa","Meccan",42],[81,"التكوير","At-Takwir","Meccan",29],[82,"الانفطار","Al-Infitar","Meccan",19],[83,"المطففين","Al-Mutaffifin","Meccan",36],[84,"الانشقاق","Al-Inshiqaq","Meccan",25],[85,"البروج","Al-Buruj","Meccan",22],[86,"الطارق","At-Tariq","Meccan",17],[87,"الأعلى","Al-A'la","Meccan",19],[88,"الغاشية","Al-Ghashiyah","Meccan",26],[89,"الفجر","Al-Fajr","Meccan",30],[90,"البلد","Al-Balad","Meccan",20],[91,"الشمس","Ash-Shams","Meccan",15],[92,"الليل","Al-Layl","Meccan",21],[93,"الضحى","Ad-Duha","Meccan",11],[94,"الشرح","Ash-Sharh","Meccan",8],[95,"التين","At-Tin","Meccan",3],[96,"العلق","Al-Alaq","Meccan",19],[97,"القدر","Al-Qadr","Meccan",5],[98,"البينة","Al-Bayyinah","Medinan",8],[99,"الزلزلة","Az-Zalzalah","Medinan",8],[100,"العاديات","Al-Adiyat","Meccan",11],[101,"القارعة","Al-Qari'ah","Meccan",11],[102,"التكاثر","At-Takathur","Meccan",8],[103,"العصر","Al-Asr","Meccan",3],[104,"الهمزة","Al-Humazah","Meccan",3],[105,"الفيل","Al-Fil","Meccan",5],[106,"قريش","Quraysh","Meccan",4],[107,"الماعون","Al-Ma'un","Meccan",4],[108,"الكوثر","Al-Kawthar","Meccan",3],[109,"الكافرون","Al-Kafirun","Meccan",6],[110,"النصر","An-Nasr","Medinan",3],[111,"المسد","Al-Masad","Meccan",5],[112,"الإخلاص","Al-Ikhlas","Meccan",4],[113,"الفلق","Al-Falaq","Meccan",5],[114,"الناس","An-Nas","Meccan",6],
].map(([number, arabicName, englishName, revelationType, ayahCount]) => ({
  number: number as number,
  arabicName: arabicName as string,
  englishName: englishName as string,
  revelationType: revelationType as "Meccan" | "Medinan",
  ayahCount: ayahCount as number,
}));

export async function fetchSurah(number: number): Promise<QuranSurah> {
  const cacheKey = `al-maher:quran:surah:${number}`;
  const cached = localStorage.getItem(cacheKey);
  if (cached) {
    try { return JSON.parse(cached) as QuranSurah; } catch { localStorage.removeItem(cacheKey); }
  }
  const response = await fetch(`https://api.alquran.cloud/v1/surah/${number}/quran-uthmani`);
  if (!response.ok) throw new Error("تعذر تحميل السورة");
  const payload = await response.json() as {
    data: { number: number; name: string; englishName: string; ayahs: QuranAyah[] };
  };
  const surah: QuranSurah = {
    number: payload.data.number,
    name: payload.data.name,
    englishName: payload.data.englishName,
    ayahs: payload.data.ayahs,
  };
  localStorage.setItem(cacheKey, JSON.stringify(surah));
  return surah;
}
