"""JunyoungJung · 2026-12-16 — 집필 블록의 렌더링과 오류를 검증한다."""

import unittest

from markdown_it import MarkdownIt

from atlas.blocks import install_blocks


def document(kind, data):
    return f":::{kind}\n{data}\n:::\n"


def render(source, features=None):
    markdown = MarkdownIt("commonmark")
    install_blocks(markdown, features or {})
    return markdown.render(source)


class AuthoringBlocks(unittest.TestCase):
    def test_definition_and_comparison_interrupt_markdown_paragraphs(self):
        source = "앞 단락\n" + document("definition 셔터 속도", "빛을 받는 시간") + document(
            "comparison",
            'title: 토큰 번호\nsubject: 광합성은\nitems: [[광, 51], [합성, 420]]\ncaption: 같은 문장',
        ) + "뒤 단락"
        html = render(source)
        self.assertIn("<p>앞 단락</p>", html)
        self.assertIn('<p class="book-definition atlas-definition"><b>셔터 속도</b>', html)
        self.assertIn('<dl class="token-table">', html)
        self.assertIn("<dt><b>합성</b></dt><dd><strong>420</strong></dd>", html)
        self.assertIn("<figcaption>같은 문장</figcaption>", html)
        self.assertIn("<p>뒤 단락</p>", html)

    def test_fenced_and_indented_code_keep_literal_colons(self):
        quoted = "> ~~~yaml\n> :::invalid\n> :::\n> ~~~\n"
        fenced = "```text\n:::definition 용어\n정의\n:::\n```\n"
        indented = "    :::invalid\n    :::\n"
        html = render(quoted + "\n" + fenced + "\n" + indented)
        self.assertIn(":::definition 용어", html)
        self.assertEqual(html.count(":::invalid"), 2)
        self.assertNotIn("atlas-", html)

    def test_structured_blocks_render_with_safe_text(self):
        fixtures = [
            ("flow", "title: 흐름\nitems: [준비, 실행]", '<ol class="block-flow"'),
            ("steps", "title: 절차\nitems: [준비, 실행]", '<ol class="ladder"'),
            ("sequence", "title: 교환\nactors: [학습자, 튜터]\nmessages: [[학습자, 튜터, 질문]]",
             "<b>학습자</b>"),
            ("branch", "title: 갈림\nitems: [[완료, '다음'], [실패, 재시도]]",
             "<dt>실패</dt><dd>재시도</dd>"),
            ("chart", "title: 점수\nitems: [[증가, 15], [감소, -10], [그대로, 0]]",
             '<i style="--bar-start:0.00000%;--bar-width:40.00000%"></i>'),
            ("reference", "title: 설명서\nurl: https://example.org/?a=1&b=2",
             'href="https://example.org/?a=1&amp;b=2"'),
        ]
        for kind, data, expected in fixtures:
            with self.subTest(kind=kind):
                html = render(document(kind, data))
                self.assertIn(f"atlas-{kind}", html)
                self.assertIn(expected, html)

        definition = render(document("definition <용어>", '<img src="x" onerror="alert(1)">'))
        self.assertIn("&lt;용어&gt;", definition)
        self.assertIn("&lt;img src=&quot;x&quot; onerror=&quot;alert(1)&quot;&gt;", definition)
        comparison = render(document(
            "comparison", 'title: "<script>"\nsubject: "&"\nitems: [["<a>", "<b>"]]',
        ))
        self.assertNotIn("<script>", comparison)
        self.assertIn("&lt;b&gt;", comparison)

    def test_feature_flags_hide_rendered_blocks_without_skipping_validation(self):
        quiz = document("quiz", "question: 왜?\nanswer: 이유")
        experiment = document("experiment", "title: 선택\nitems: [[첫 값, 첫 결과], [다음 값, 다음 결과]]")
        html = render(quiz + experiment)
        self.assertIn('<details class="atlas-quiz"><summary>왜?</summary>', html)
        self.assertIn('aria-pressed="true" data-atlas-choice="0"', html)
        self.assertIn('aria-pressed="false" data-atlas-choice="1"', html)
        self.assertIn('<p data-atlas-feedback="1" hidden>다음 결과</p>', html)
        html = render(quiz + experiment, {"quiz": False, "playground": False})
        self.assertEqual(html, "")
        with self.assertRaisesRegex(ValueError, "필수 필드"):
            render(document("quiz", "question: 왜?"), {"quiz": False})

    def test_malformed_blocks_report_the_authoring_line_in_korean(self):
        fixtures = [
            (document("unknown", "title: 제목"), "지원하지 않는 블록"),
            (document("definition", "정의"), "정의 제목"),
            (document("steps 부제", "items: [one]"), "여는 줄"),
            (":::quiz\nquestion: 질문", "닫는"),
            (document("quiz", "question: 질문\nanswer: 답\nanswer: 다른 답"), "중복"),
            (document("quiz", "question: &q 질문\nanswer: *q"), "별칭"),
            (document("quiz", "question: [\nanswer: 대답"), "형식"),
            (document("quiz", "question: !untrusted 질문\nanswer: 대답"), "형식"),
            (document("quiz", "question: 질문\nanswer: 대답\nextra: 값"), "필드"),
            (document("comparison", "title: 제목\nsubject: 주제\nitems: [[항목]]"), "값 2개"),
            (document("sequence", "title: 교환\nactors: [튜터]\nmessages: [[학습자, 튜터, 질문]]"),
             "actors에 있어야"),
            (document("chart", 'title: 점수\nitems: [[빈 점수, .inf]]'), "유한한 숫자"),
            (document("code", "file: practice/loop.py"), "atlas.yaml이 있는 교재"),
        ]
        for source, reason in fixtures:
            with self.subTest(reason=reason):
                with self.assertRaisesRegex(ValueError, f"3행.*{reason}"):
                    render("문서 제목\n\n" + source)

    def test_reference_rejects_active_and_ambiguous_addresses(self):
        for url in ("javascript:alert(1)", "data:text/html,hello", "//outside.example",
                    "https://", "java\tscript:alert(1)", "\\outside.example", "#next", "missing.md"):
            with self.subTest(url=url):
                with self.assertRaisesRegex(ValueError, "HTTP"):
                    render(document("reference", f"title: 참고\nurl: '{url}'"))

    def test_indented_yaml_keeps_literal_closing_marker_in_multiline_answer(self):
        html = render(document("quiz", "question: 문법은?\nanswer: |\n  :::\n  위 줄을 사용"))
        self.assertIn(":::\n위 줄을 사용", html)


if __name__ == "__main__":
    unittest.main()
