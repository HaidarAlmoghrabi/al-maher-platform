import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import '../../../core/design_tokens.dart';
import '../../../core/providers.dart';
import '../../../l10n/app_localizations.dart';

class LoginScreen extends ConsumerStatefulWidget {
  const LoginScreen({super.key});

  @override
  ConsumerState<LoginScreen> createState() => _LoginScreenState();
}

class _LoginScreenState extends ConsumerState<LoginScreen> {
  final _formKey = GlobalKey<FormState>();
  final _username = TextEditingController();
  final _password = TextEditingController();
  bool _busy = false;
  String? _error;

  @override
  void dispose() {
    _username.dispose();
    _password.dispose();
    super.dispose();
  }

  Future<void> _submit() async {
    if (!_formKey.currentState!.validate()) return;
    setState(() {
      _busy = true;
      _error = null;
    });
    try {
      final user = await ref.read(apiClientProvider).login(
            _username.text.trim(),
            _password.text,
          );
      if (!mounted) return;
      ref.read(authUserProvider.notifier).state = user;
      ref.read(guestModeProvider.notifier).state = false;
    } catch (error) {
      if (mounted) setState(() => _error = error.toString());
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final locale = ref.watch(localeProvider);
    final isArabic = locale.languageCode == 'ar';
    final strings = AppLocalizations.of(context)!;
    return Scaffold(
      body: Center(
        child: SingleChildScrollView(
          padding: const EdgeInsets.all(24),
          child: ConstrainedBox(
            constraints: const BoxConstraints(maxWidth: 420),
            child: Form(
              key: _formKey,
              child: Column(
                mainAxisSize: MainAxisSize.min,
                children: [
                  Image.asset('assets/images/logo.png', width: 120, height: 120),
                  const SizedBox(height: 12),
                  Text(
                    isArabic ? 'الماهر بالقرآن' : 'Al-Maher bil-Quran',
                    style: Theme.of(context).textTheme.headlineSmall?.copyWith(
                          color: gold,
                          fontWeight: FontWeight.bold,
                        ),
                  ),
                  const SizedBox(height: 6),
                  Text(isArabic ? 'جامع الإيمان · المزرعة' : 'Al-Iman Mosque · Al-Mazra’a'),
                  const SizedBox(height: 26),
                  TextFormField(
                    controller: _username,
                    textInputAction: TextInputAction.next,
                    autofillHints: const [AutofillHints.username],
                    decoration: InputDecoration(
                      labelText: isArabic ? 'اسم المستخدم' : 'Username',
                      border: const OutlineInputBorder(),
                    ),
                    validator: (value) => value == null || value.trim().length < 3
                        ? (isArabic ? 'أدخل اسم مستخدم صحيحاً' : 'Enter a valid username')
                        : null,
                  ),
                  const SizedBox(height: 14),
                  TextFormField(
                    controller: _password,
                    obscureText: true,
                    autofillHints: const [AutofillHints.password],
                    decoration: InputDecoration(
                      labelText: isArabic ? 'كلمة المرور' : 'Password',
                      border: const OutlineInputBorder(),
                    ),
                    validator: (value) => value == null || value.isEmpty
                        ? (isArabic ? 'أدخل كلمة المرور' : 'Enter your password')
                        : null,
                    onFieldSubmitted: (_) => _submit(),
                  ),
                  if (_error != null) ...[
                    const SizedBox(height: 12),
                    Text(_error!, style: const TextStyle(color: Colors.redAccent)),
                  ],
                  const SizedBox(height: 18),
                  SizedBox(
                    width: double.infinity,
                    child: FilledButton(
                      onPressed: _busy ? null : _submit,
                      child: Text(_busy ? '…' : (isArabic ? 'تسجيل الدخول' : 'Sign in')),
                    ),
                  ),
                  TextButton(
                    onPressed: _busy
                        ? null
                        : () => ref.read(guestModeProvider.notifier).state = true,
                    child: Text(strings.continueAsGuest),
                  ),
                  TextButton(
                    onPressed: () => ref.read(localeProvider.notifier).state =
                        isArabic ? const Locale('en') : const Locale('ar'),
                    child: Text(isArabic ? 'English' : 'العربية'),
                  ),
                ],
              ),
            ),
          ),
        ),
      ),
    );
  }
}
