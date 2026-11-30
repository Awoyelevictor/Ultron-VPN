import 'package:flutter_test/flutter_test.dart';
import 'package:ultron_vpn/main.dart';

void main() {
  testWidgets('shows honest unconfigured gateway state', (tester) async {
    await tester.pumpWidget(const UltronVpnApp());

    expect(find.text('ULTRON'), findsOneWidget);
    expect(find.text('Not protected — gateway not configured'), findsOneWidget);
    expect(find.text('CONNECTING UNAVAILABLE'), findsOneWidget);
  });
}
