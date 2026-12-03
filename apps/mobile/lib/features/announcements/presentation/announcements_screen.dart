import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import '../../../core/design_tokens.dart';
import '../../../core/providers.dart';
import '../../../l10n/app_localizations.dart';

class AnnouncementsScreen extends ConsumerStatefulWidget {
  const AnnouncementsScreen({super.key, this.publicOnly = false});

  final bool publicOnly;

  @override
  ConsumerState<AnnouncementsScreen> createState() => _AnnouncementsScreenState();
}

class _AnnouncementsScreenState extends ConsumerState<AnnouncementsScreen> {
  late Future<List<Map<String, dynamic>>> _announcements;

  @override
  void initState() {
    super.initState();
    _announcements = ref.read(apiClientProvider).getAnnouncements(publicOnly: widget.publicOnly);
  }

  @override
  Widget build(BuildContext context) {
    final isArabic = ref.watch(localeProvider).languageCode == 'ar';
    final strings = AppLocalizations.of(context)!;
    return FutureBuilder<List<Map<String, dynamic>>>(
      future: _announcements,
      builder: (context, snapshot) {
        if (snapshot.connectionState == ConnectionState.waiting) {
          return const Center(child: CircularProgressIndicator(color: gold));
        }
        if (snapshot.hasError) {
          return Center(child: Text(snapshot.error.toString(), textAlign: TextAlign.center));
        }
        final announcements = snapshot.data ?? const [];
        if (announcements.isEmpty) {
          return Center(child: Text(strings.noAnnouncements));
        }
        return RefreshIndicator(
          onRefresh: () async {
            final next = ref.read(apiClientProvider).getAnnouncements(publicOnly: widget.publicOnly);
            setState(() => _announcements = next);
            await next;
          },
          child: ListView.builder(
            padding: const EdgeInsets.all(16),
            itemCount: announcements.length,
            itemBuilder: (context, index) {
              final item = announcements[index];
              return Card(
                margin: const EdgeInsets.only(bottom: 12),
                child: ListTile(
                  leading: const Icon(Icons.campaign_outlined, color: gold),
                  title: Text((isArabic ? item['titleAr'] : item['titleEn']) as String? ?? ''),
                  subtitle: Padding(
                    padding: const EdgeInsets.only(top: 8),
                    child: Text((isArabic ? item['bodyAr'] : item['bodyEn']) as String? ?? ''),
                  ),
                ),
              );
            },
          ),
        );
      },
    );
  }
}
