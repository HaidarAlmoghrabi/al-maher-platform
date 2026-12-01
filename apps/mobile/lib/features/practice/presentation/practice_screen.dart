import 'dart:io';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:path_provider/path_provider.dart';
import 'package:record/record.dart';
import '../../../core/design_tokens.dart';
import '../../../core/providers.dart';
import '../../../l10n/app_localizations.dart';

class PracticeScreen extends ConsumerStatefulWidget {
  const PracticeScreen({super.key});

  @override
  ConsumerState<PracticeScreen> createState() => _PracticeScreenState();
}

class _PracticeScreenState extends ConsumerState<PracticeScreen> {
  final AudioRecorder _recorder = AudioRecorder();
  late Future<List<Map<String, dynamic>>> _lessons;
  String? _lessonId;
  String? _recordingPath;
  bool _recording = false;
  bool _busy = false;
  String? _message;

  @override
  void initState() {
    super.initState();
    _lessons = ref.read(apiClientProvider).getLessons();
  }

  @override
  void dispose() {
    _recorder.dispose();
    super.dispose();
  }

  Future<void> _toggleRecording() async {
    if (_recording) {
      final path = await _recorder.stop();
      if (mounted) {
        setState(() {
          _recording = false;
          _recordingPath = path;
        });
      }
      return;
    }
    final lessonId = _lessonId;
    if (lessonId == null) {
      setState(() => _message = AppLocalizations.of(context)!.chooseLessonFirst);
      return;
    }
    if (!await _recorder.hasPermission()) {
      setState(() => _message = AppLocalizations.of(context)!.microphonePermission);
      return;
    }
    final directory = await getTemporaryDirectory();
    final path = '${directory.path}${Platform.pathSeparator}recitation-${DateTime.now().millisecondsSinceEpoch}.m4a';
    await _recorder.start(
      const RecordConfig(encoder: AudioEncoder.aacLc, bitRate: 64000, sampleRate: 24000),
      path: path,
    );
    if (mounted) {
      setState(() {
        _recording = true;
        _recordingPath = null;
        _message = null;
      });
    }
  }

  Future<void> _submit() async {
    final path = _recordingPath;
    final lessonId = _lessonId;
    if (path == null || lessonId == null) return;
    setState(() {
      _busy = true;
      _message = null;
    });
    try {
      await ref.read(apiClientProvider).submitAudio(
            lessonId: lessonId,
            bytes: await File(path).readAsBytes(),
            contentType: 'audio/mp4',
          );
      if (mounted) {
        setState(() {
          _recordingPath = null;
          _message = AppLocalizations.of(context)!.submissionSent;
        });
      }
    } catch (error) {
      if (mounted) setState(() => _message = error.toString());
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  @override
  Widget build(BuildContext context) => FutureBuilder<List<Map<String, dynamic>>>(
        future: _lessons,
        builder: (context, snapshot) {
          final strings = AppLocalizations.of(context)!;
          if (snapshot.connectionState == ConnectionState.waiting) {
            return const Center(child: CircularProgressIndicator(color: gold));
          }
          final lessons = snapshot.data ?? const [];
          final locale = ref.watch(localeProvider);
          return ListView(
            padding: const EdgeInsets.all(20),
            children: [
              Text(
                strings.recitationPractice,
                style: Theme.of(context).textTheme.headlineSmall,
              ),
              const SizedBox(height: 8),
              Text(strings.practiceDescription),
              const SizedBox(height: 22),
              DropdownButtonFormField<String>(
                initialValue: _lessonId,
                decoration: InputDecoration(
                  labelText: strings.selectLesson,
                  border: const OutlineInputBorder(),
                ),
                items: lessons.map((lesson) {
                  final title = locale.languageCode == 'ar'
                      ? lesson['titleAr'] as String? ?? ''
                      : lesson['titleEn'] as String? ?? '';
                  return DropdownMenuItem(value: lesson['id'] as String, child: Text(title));
                }).toList(),
                onChanged: _recording ? null : (value) => setState(() => _lessonId = value),
              ),
              const SizedBox(height: 24),
              Center(
                child: IconButton.filled(
                  onPressed: _busy ? null : _toggleRecording,
                  iconSize: 38,
                  padding: const EdgeInsets.all(22),
                  style: IconButton.styleFrom(
                    backgroundColor: _recording ? Colors.redAccent : gold,
                    foregroundColor: Colors.black,
                  ),
                  icon: Icon(_recording ? Icons.stop : Icons.mic),
                ),
              ),
              const SizedBox(height: 12),
              Center(child: Text(_recording ? strings.recording : strings.startRecording)),
              if (_recordingPath != null) ...[
                const SizedBox(height: 16),
                FilledButton.icon(
                  onPressed: _busy ? null : _submit,
                  icon: const Icon(Icons.send),
                  label: Text(_busy ? strings.sending : strings.sendToSupervisor),
                ),
              ],
              if (_message != null) ...[
                const SizedBox(height: 12),
                Text(_message!, textAlign: TextAlign.center),
              ],
              if (snapshot.hasError) Text(snapshot.error.toString()),
            ],
          );
        },
      );
}
