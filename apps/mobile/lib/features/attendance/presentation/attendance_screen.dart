import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:intl/intl.dart';
import 'package:timezone/timezone.dart' as timezone;
import '../../../core/design_tokens.dart';
import '../../../core/providers.dart';
import '../../../l10n/app_localizations.dart';

class AttendanceScreen extends ConsumerStatefulWidget {
  const AttendanceScreen({super.key});

  @override
  ConsumerState<AttendanceScreen> createState() => _AttendanceScreenState();
}

class _AttendanceScreenState extends ConsumerState<AttendanceScreen> {
  late Future<List<Map<String, dynamic>>> _students;
  final Set<String> _present = {};
  bool _saving = false;
  String? _message;

  @override
  void initState() {
    super.initState();
    _students = ref.read(apiClientProvider).getStudents();
  }

  Future<void> _save(List<Map<String, dynamic>> students) async {
    final strings = AppLocalizations.of(context)!;
    final user = ref.read(authUserProvider) ?? {};
    final circleId = user['circleId'] as String?;
    if (circleId == null) {
      setState(() => _message = strings.noStudents);
      return;
    }
    setState(() {
      _saving = true;
      _message = null;
    });
    try {
      final date = DateFormat('yyyy-MM-dd').format(
        timezone.TZDateTime.now(timezone.getLocation('Asia/Damascus')),
      );
      await Future.wait(students.map((student) {
        final id = student['id'] as String;
        return ref.read(apiClientProvider).recordAttendance(
              circleId: circleId,
              studentId: id,
              date: date,
              present: _present.contains(id),
            );
      }));
      if (mounted) setState(() => _message = strings.attendanceSaved);
    } catch (error) {
      if (mounted) setState(() => _message = error.toString());
    } finally {
      if (mounted) setState(() => _saving = false);
    }
  }

  @override
  Widget build(BuildContext context) => FutureBuilder<List<Map<String, dynamic>>>(
        future: _students,
        builder: (context, snapshot) {
          final strings = AppLocalizations.of(context)!;
          if (snapshot.connectionState == ConnectionState.waiting) {
            return const Center(child: CircularProgressIndicator(color: gold));
          }
          final user = ref.watch(authUserProvider) ?? {};
          final circleId = user['circleId'];
          final students = (snapshot.data ?? const [])
              .where((student) => student['circleId'] == circleId)
              .toList();
          if (snapshot.hasError) return Center(child: Text(snapshot.error.toString()));
          if (students.isEmpty) return Center(child: Text(strings.noStudents));
          return Column(children: [
            Padding(
              padding: const EdgeInsets.all(16),
              child: Row(children: [
                Expanded(child: Text(strings.todayAttendance, style: Theme.of(context).textTheme.titleLarge)),
                FilledButton(
                  onPressed: _saving ? null : () => _save(students),
                  child: Text(_saving ? strings.saving : strings.saveAttendance),
                ),
              ]),
            ),
            if (_message != null) Padding(padding: const EdgeInsets.all(8), child: Text(_message!)),
            Expanded(
              child: ListView.builder(
                itemCount: students.length,
                itemBuilder: (context, index) {
                  final student = students[index];
                  final id = student['id'] as String;
                  return CheckboxListTile(
                    value: _present.contains(id),
                    activeColor: green,
                    title: Text(student['fullName'] as String? ?? ''),
                    subtitle: Text(student['username'] as String? ?? ''),
                    onChanged: (value) => setState(() {
                      if (value == true) {
                        _present.add(id);
                      } else {
                        _present.remove(id);
                      }
                    }),
                  );
                },
              ),
            ),
          ]);
        },
      );
}
