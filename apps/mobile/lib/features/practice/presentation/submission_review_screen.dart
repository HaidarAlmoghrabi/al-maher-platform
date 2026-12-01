import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:just_audio/just_audio.dart';
import '../../../core/design_tokens.dart';
import '../../../core/providers.dart';
import '../../../l10n/app_localizations.dart';

class SubmissionReviewScreen extends ConsumerStatefulWidget {
  const SubmissionReviewScreen({super.key});

  @override
  ConsumerState<SubmissionReviewScreen> createState() => _SubmissionReviewScreenState();
}

class _SubmissionReviewScreenState extends ConsumerState<SubmissionReviewScreen> {
  final AudioPlayer _player = AudioPlayer();
  late Future<List<Map<String, dynamic>>> _submissions;
  String? _playingId;
  String? _error;

  @override
  void initState() {
    super.initState();
    _submissions = ref.read(apiClientProvider).getSubmissions();
  }

  @override
  void dispose() {
    _player.dispose();
    super.dispose();
  }

  Future<void> _play(String id) async {
    try {
      final url = await ref.read(apiClientProvider).getSubmissionPlaybackUrl(id);
      await _player.setUrl(url);
      await _player.play();
      if (mounted) setState(() => _playingId = id);
    } catch (error) {
      if (mounted) setState(() => _error = error.toString());
    }
  }

  Future<void> _review(String id, bool approved) async {
    try {
      await ref.read(apiClientProvider).reviewSubmission(id, approved: approved);
      final next = ref.read(apiClientProvider).getSubmissions();
      setState(() => _submissions = next);
      await next;
    } catch (error) {
      if (mounted) setState(() => _error = error.toString());
    }
  }

  @override
  Widget build(BuildContext context) {
    final strings = AppLocalizations.of(context)!;
    final isArabic = ref.watch(localeProvider).languageCode == 'ar';
    return FutureBuilder<List<Map<String, dynamic>>>(
      future: _submissions,
      builder: (context, snapshot) {
        if (snapshot.connectionState == ConnectionState.waiting) {
          return const Center(child: CircularProgressIndicator(color: gold));
        }
        if (snapshot.hasError) return Center(child: Text(snapshot.error.toString()));
        final items = snapshot.data ?? const [];
        if (items.isEmpty) return Center(child: Text(strings.noSubmissions));
        return ListView.builder(
          padding: const EdgeInsets.all(14),
          itemCount: items.length,
          itemBuilder: (context, index) {
            final item = items[index];
            final student = item['student'] as Map<String, dynamic>? ?? {};
            final lesson = item['lesson'] as Map<String, dynamic>? ?? {};
            final status = item['status'] as String? ?? '';
            final reviewed = status != 'SUBMITTED';
            return Card(
              margin: const EdgeInsets.only(bottom: 10),
              child: Padding(
                padding: const EdgeInsets.all(12),
                child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                  Text(student['fullName'] as String? ?? '', style: Theme.of(context).textTheme.titleMedium),
                  Text((isArabic ? lesson['titleAr'] : lesson['titleEn']) as String? ?? ''),
                  Row(children: [
                    IconButton(
                      tooltip: _playingId == item['id'] ? strings.stopPlayback : strings.playRecording,
                      onPressed: () async {
                        if (_playingId == item['id']) {
                          await _player.stop();
                          if (mounted) setState(() => _playingId = null);
                        } else {
                          await _play(item['id'] as String);
                        }
                      },
                      icon: Icon(_playingId == item['id'] ? Icons.stop_circle_outlined : Icons.play_circle_outline, color: gold),
                    ),
                    const Spacer(),
                    if (!reviewed) ...[
                      IconButton(
                        tooltip: strings.needsRetry,
                        onPressed: () => _review(item['id'] as String, false),
                        icon: const Icon(Icons.refresh, color: Colors.orange),
                      ),
                      IconButton(
                        tooltip: strings.approve,
                        onPressed: () => _review(item['id'] as String, true),
                        icon: const Icon(Icons.check_circle_outline, color: green),
                      ),
                    ] else
                      Text(status == 'REVIEWED' ? strings.approved : strings.needsRetry),
                  ]),
                  if (_error != null) Text(_error!, style: const TextStyle(color: Colors.redAccent)),
                ]),
              ),
            );
          },
        );
      },
    );
  }
}
