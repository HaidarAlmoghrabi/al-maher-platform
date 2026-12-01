import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:video_player/video_player.dart';
import '../../../core/design_tokens.dart';
import '../../../core/providers.dart';
import '../../../l10n/app_localizations.dart';

class LessonsScreen extends ConsumerStatefulWidget {
  const LessonsScreen({super.key});

  @override
  ConsumerState<LessonsScreen> createState() => _LessonsScreenState();
}

class _LessonsScreenState extends ConsumerState<LessonsScreen> {
  late Future<List<Map<String, dynamic>>> _lessons;

  @override
  void initState() {
    super.initState();
    _lessons = ref.read(apiClientProvider).getLessons();
  }

  Future<void> _refresh() async {
    final next = ref.read(apiClientProvider).getLessons();
    setState(() => _lessons = next);
    await next;
  }

  @override
  Widget build(BuildContext context) => FutureBuilder<List<Map<String, dynamic>>>(
        future: _lessons,
        builder: (context, snapshot) {
          final strings = AppLocalizations.of(context)!;
          final locale = ref.watch(localeProvider);
          if (snapshot.connectionState == ConnectionState.waiting) {
            return const Center(child: CircularProgressIndicator(color: gold));
          }
          if (snapshot.hasError) {
            return Center(
              child: Column(mainAxisSize: MainAxisSize.min, children: [
                Text(snapshot.error.toString(), textAlign: TextAlign.center),
                TextButton(onPressed: _refresh, child: Text(strings.retry)),
              ]),
            );
          }
          final lessons = snapshot.data ?? const [];
          if (lessons.isEmpty) return Center(child: Text(strings.noLessons));
          return RefreshIndicator(
            onRefresh: _refresh,
            child: ListView.builder(
              padding: const EdgeInsets.all(16),
              itemCount: lessons.length,
              itemBuilder: (context, index) {
                final lesson = lessons[index];
                final title = locale.languageCode == 'ar'
                    ? lesson['titleAr'] as String? ?? ''
                    : lesson['titleEn'] as String? ?? '';
                return Card(
                  margin: const EdgeInsets.only(bottom: 12),
                  child: ListTile(
                    leading: const Icon(Icons.menu_book, color: gold),
                    title: Text(title),
                    subtitle: Text(
                      lesson['weekOf'] == null
                          ? strings.generalLecture
                          : '${strings.week} · ${lesson['weekOf'].toString().substring(0, 10)}',
                    ),
                    trailing: lesson['videoStorageKey'] == null
                        ? null
                        : IconButton(
                            tooltip: strings.playLesson,
                            icon: const Icon(Icons.play_circle_outline, color: gold),
                            onPressed: () => _playVideo(context, lesson),
                          ),
                  ),
                );
              },
            ),
          );
        },
      );

  Future<void> _playVideo(
    BuildContext context,
    Map<String, dynamic> lesson,
  ) async {
    try {
      final url = await ref.read(apiClientProvider).getPlaybackUrl(lesson['id'] as String);
      if (!context.mounted) return;
      await showDialog<void>(
        context: context,
        builder: (context) => Dialog(
          child: Padding(
            padding: const EdgeInsets.all(16),
            child: _LessonVideo(url: url),
          ),
        ),
      );
    } catch (error) {
      if (context.mounted) {
        ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(error.toString())));
      }
    }
  }
}

class _LessonVideo extends StatefulWidget {
  const _LessonVideo({required this.url});
  final String url;

  @override
  State<_LessonVideo> createState() => _LessonVideoState();
}

class _LessonVideoState extends State<_LessonVideo> {
  late final VideoPlayerController _controller;
  late final Future<void> _initialized;

  @override
  void initState() {
    super.initState();
    _controller = VideoPlayerController.networkUrl(Uri.parse(widget.url));
    _initialized = _controller.initialize();
  }

  @override
  void dispose() {
    _controller.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) => FutureBuilder<void>(
        future: _initialized,
        builder: (context, snapshot) {
          if (snapshot.hasError) return Text('تعذر تشغيل الفيديو: ${snapshot.error}');
          if (snapshot.connectionState != ConnectionState.done) {
            return const Center(child: CircularProgressIndicator());
          }
          return Column(mainAxisSize: MainAxisSize.min, children: [
            AspectRatio(aspectRatio: _controller.value.aspectRatio, child: VideoPlayer(_controller)),
            IconButton(
              onPressed: () => setState(() {
                _controller.value.isPlaying ? _controller.pause() : _controller.play();
              }),
              icon: Icon(_controller.value.isPlaying ? Icons.pause : Icons.play_arrow),
            ),
          ]);
        },
      );
}
