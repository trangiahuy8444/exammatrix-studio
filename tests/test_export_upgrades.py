"""Kiểm thử nâng cấp xuất Word, chuẩn hóa dấu chấm, dồn hàng phương án và trộn cân bằng Latin."""
import io
import json
import tempfile
import unittest
import zipfile
from collections import Counter
from pathlib import Path

from docx import Document
from docx.oxml.ns import qn

from bank_service import BankService
from exports import (
    _estimate_tnr_width_cm,
    _format_mc_docx,
    _normalize_option_period,
    export_answer_grid_docx,
    export_document,
)


class PunctuationNormalizationTests(unittest.TestCase):
    def test_adds_period_to_vietnamese_prose_and_preserves_code_numbers_domains(self):
        prose = [
            ('Quản lý tệp tin và thư mục', 'Quản lý tệp tin và thư mục.'),
            ('Thông tin chính xác và kịp thời', 'Thông tin chính xác và kịp thời.'),
            ('Đã có dấu chấm sẵn.', 'Đã có dấu chấm sẵn.'),
            ('Kết thúc bằng dấu hỏi?', 'Kết thúc bằng dấu hỏi?'),
        ]
        for raw, expected in prose:
            self.assertEqual(_normalize_option_period(raw), expected)

        untouched = [
            'Một',
            'int',
            'true',
            'false',
            'My country',
            'Option A',
            '12.6',
            '16 GB',
            '0 1 2',
            'type()',
            'print(x)',
            'a + b = 10',
            'input <biến> : <Dòng thông báo>',
            'com.vn',
            'edu.vn',
            '.docx',
            '.sb3',
            '>>> print(1)',
        ]
        for raw in untouched:
            self.assertEqual(_normalize_option_period(raw), raw, f'Không được thêm dấu chấm cho {raw!r}')


class McCompactionTests(unittest.TestCase):
    def test_tnr_estimator_and_row_compaction(self):
        self.assertGreater(
            _estimate_tnr_width_cm('MMMMMMMM', 11.0),
            _estimate_tnr_width_cm('iiiiiiii', 11.0),
        )
        doc1 = Document()
        ps1 = _format_mc_docx(doc1, ['Một', 'Hai', 'Ba', 'Bốn'], content_width_cm=16.5)
        self.assertEqual(len(ps1), 1)
        self.assertFalse(ps1[0].paragraph_format.keep_with_next)
        for stop in ps1[0].paragraph_format.tab_stops:
            self.assertLess(stop.position.cm, 16.5)

        med = ['Lưu trữ dữ liệu đám mây', 'Truyền thông tin qua mạng', 'Bảo mật tài khoản cá nhân', 'Xử lý bảng tính tự động']
        doc2 = Document()
        ps2 = _format_mc_docx(doc2, med, content_width_cm=16.5)
        self.assertEqual(len(ps2), 2)
        self.assertTrue(ps2[0].paragraph_format.keep_with_next)
        self.assertFalse(ps2[1].paragraph_format.keep_with_next)

        long_opts = [
            'Sử dụng phần mềm bảng tính để tổng hợp, tính toán và vẽ biểu đồ trực quan hóa dữ liệu bán hàng hàng tháng.',
            'Viết chương trình điều khiển nhân vật di chuyển liên tục trên sân khấu khi người dùng nhấn phím mũi tên.',
            'Kiểm tra nguồn gốc thông tin trên mạng xã hội trước khi chia sẻ nhằm tránh lan truyền tin giả gây hoang mang.',
            'Thiết lập mật khẩu mạnh kết hợp chữ hoa, chữ thường, chữ số và ký tự đặc biệt cho tất cả tài khoản.',
        ]
        doc4 = Document()
        ps4 = _format_mc_docx(doc4, long_opts, content_width_cm=16.5)
        self.assertEqual(len(ps4), 4)
        self.assertTrue(all(p.paragraph_format.keep_with_next for p in ps4[:3]))
        self.assertFalse(ps4[-1].paragraph_format.keep_with_next)


class AnswerKeyAndGridLayoutTests(unittest.TestCase):
    def test_teacher_docx_uses_14_col_mc_chunks_and_merged_essay_cells(self):
        qs = [
            dict(
                id=f'M{i}', type='MC', slot_number=i, points=0.25,
                question=f'Câu hỏi trắc nghiệm {i}?',
                options=['Một', 'Hai', 'Ba', 'Bốn'], correct=(i - 1) % 4,
            )
            for i in range(1, 29)
        ] + [
            dict(
                id='E1', type='ES', slot_number=1, points=1.0, max_score=1.0,
                question='Trình bày hai bước giải quyết vấn đề.',
                rubric=[
                    dict(criterion='Bước thứ nhất nêu đúng yêu cầu', points=0.5),
                    dict(criterion='Bước thứ hai giải thích rõ ràng', points=0.5),
                ],
            )
        ]
        rec = dict(title='Đề kiểm tra Cuối HK1', grade=8, exam_type='CK1', subject_name='Tin học', questions=qs)
        raw, _, _ = export_document(rec, fmt='docx', answers=True)
        doc = Document(io.BytesIO(raw))

        # 28 MC questions -> 2 tables of 14 items each (15 columns: Câu + 14)
        mc_tables = [t for t in doc.tables if t.rows and t.rows[0].cells[0].text == 'Câu']
        self.assertEqual([len(t.columns) for t in mc_tables], [15, 15])

        # Essay rubric table -> Câu / Ý cells vertically merged (restart + continue)
        es_table = next(t for t in doc.tables if t.rows and t.rows[0].cells[0].text == 'Câu / Ý')
        vm1 = es_table.rows[1].cells[0]._tc.tcPr.find(qn('w:vMerge'))
        vm2 = es_table.rows[2].cells[0]._tc.tcPr.find(qn('w:vMerge'))
        self.assertIsNotNone(vm1)
        self.assertEqual(vm1.get(qn('w:val')), 'restart')
        self.assertIsNotNone(vm2)

    def test_answer_grid_docx_includes_vertical_codes_and_essay_rubrics(self):
        grid = {
            'codes': ['101', '102', '103', '104'],
            'mc': {i: {'101': 'A', '102': 'B', '103': 'C', '104': 'D'} for i in range(1, 29)},
            'es_rubrics': [
                dict(
                    slot_number=1, points=1.0, max_score=1.0,
                    rubric=[
                        dict(criterion='Trình bày đúng khái niệm', points=0.5),
                        dict(criterion='Cho ví dụ minh họa hợp lý', points=0.5),
                    ],
                )
            ],
        }
        raw = export_answer_grid_docx(grid, meta={'subject_name': 'Tin học', 'grade': 8})
        doc = Document(io.BytesIO(raw))
        mc_tbl = doc.tables[0]
        self.assertEqual([c.text for c in mc_tbl.rows[0].cells], ['Câu', 'Mã 101', 'Mã 102', 'Mã 103', 'Mã 104'])
        self.assertEqual(len(mc_tbl.rows), 29)
        es_tbl = doc.tables[1]
        self.assertEqual(es_tbl.rows[0].cells[0].text, 'Câu / Ý')
        vm1 = es_tbl.rows[1].cells[0]._tc.tcPr.find(qn('w:vMerge'))
        self.assertIsNotNone(vm1)
        self.assertEqual(vm1.get(qn('w:val')), 'restart')
        sec = doc.sections[0]
        max_w = sec.page_width - sec.left_margin - sec.right_margin + 1000
        for tbl in doc.tables:
            self.assertLessEqual(sum(col.width for col in tbl.columns), max_w)


class LatinBalancedShuffleTests(unittest.TestCase):
    def test_options_only_shuffle_is_latin_balanced_for_28_mc_and_4_codes(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            bank = root / 'bank.json'
            bank.write_text(json.dumps({'ppct': {'lessons': []}, 'questions': []}))
            svc = BankService(bank, root)
            questions = [
                dict(
                    id=f'Q{i}', type='MC', slot_number=i, points=0.25,
                    question=f'Câu hỏi {i}?',
                    options=[f'Phương án đúng {i}', f'Nhiễu 1 {i}', f'Nhiễu 2 {i}', f'Nhiễu 3 {i}'],
                    correct=0,
                )
                for i in range(1, 29)
            ] + [
                dict(
                    id='ES1', type='ES', slot_number=1, points=3.0, max_score=1.0,
                    question='Câu tự luận giữ nguyên?',
                    rubric=[dict(criterion='Ý 1', points=0.5), dict(criterion='Ý 2', points=0.5)],
                )
            ]
            exam = dict(id='EXAM-LATIN', title='Đề Tin 8', grade=8, exam_type='CK1', subject_name='Tin học', questions=questions)
            svc._atomic_save(root / 'exams.json', [exam])

            res = svc.create_permuted_exams(
                'EXAM-LATIN', codes=['101', '102', '103', '104'],
                shuffle_questions=False, shuffle_options=True, seed='latin-8',
            )
            grid = res['answer_grid']['mc']
            # Every MC question keeps its slot and receives 4 distinct letters across the 4 codes
            for slot in range(1, 29):
                letters = [grid[slot][c] for c in ('101', '102', '103', '104')]
                self.assertEqual(set(letters), {'A', 'B', 'C', 'D'}, f'Câu {slot} trùng chữ cái: {letters}')
            # Every exam code gets exact 7-7-7-7 distribution
            for code in ('101', '102', '103', '104'):
                counts = Counter(grid[slot][code] for slot in range(1, 29))
                self.assertEqual(dict(counts), {'A': 7, 'B': 7, 'C': 7, 'D': 7}, f'Mã {code} mất cân bằng: {counts}')

            # Export bundle ZIP contains master grid with essay rubric & combined print pack
            zip_raw, _, _ = svc.export_exam_bundle('EXAM-LATIN', fmt='docx')
            with zipfile.ZipFile(io.BytesIO(zip_raw)) as z:
                grid_bytes = next(
                    z.read(name) for name in z.namelist()
                    if 'Bang_dap_an_tong_hop_cac_ma_de.docx' in name
                )
                comb_bytes = next(
                    z.read(name) for name in z.namelist()
                    if 'Bo_4_Ma_De_Gop_In.docx' in name
                )
            gdoc = Document(io.BytesIO(grid_bytes))
            self.assertEqual(len(gdoc.tables), 2)
            self.assertEqual(gdoc.tables[1].rows[0].cells[0].text, 'Câu / Ý')
            cdoc = Document(io.BytesIO(comb_bytes))
            self.assertEqual(len(cdoc.sections), 4)
            combined_direct, comb_name = svc.export_combined_exams('EXAM-LATIN')
            self.assertTrue(comb_name.startswith('Bo_4_Ma_De'))
            self.assertEqual(len(Document(io.BytesIO(combined_direct)).sections), 4)
            grid_direct, grid_name = svc.export_master_answer_grid('EXAM-LATIN')
            self.assertTrue(grid_name.startswith('Bang_dap_an_tong_hop'))
            self.assertEqual(len(Document(io.BytesIO(grid_direct)).tables), 2)

    def test_keep_es_in_revision_allocates_outside_to_mc(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            qs = [
                dict(
                    id=f'MC{i}', grade=8, subject_name='Tin học', type='MC', lesson_code='B1', level='Biết',
                    learning_outcome='Nhận biết dữ liệu.', question=f'Câu trắc nghiệm {i}?',
                    options=['A1', 'B1', 'C1', 'D1'], correct=0, option_explanations=['a', 'b', 'c', 'd'],
                    review_status='approved', max_score=1,
                )
                for i in range(1, 35)
            ] + [
                dict(
                    id=f'ES{i}', grade=8, subject_name='Tin học', type='ES', lesson_code='B1', level='Vận dụng',
                    learning_outcome='Nhận biết dữ liệu.', question=f'Câu tự luận {i}: giải thích.',
                    rubric=[dict(criterion='Ý 1', points=0.5), dict(criterion='Ý 2', points=0.5)],
                    review_status='approved', max_score=1,
                )
                for i in range(1, 3)
            ]
            bank_data = {
                'ppct': {'lessons': [{'grade': 8, 'subject_name': 'Tin học', 'lesson_code': 'B1', 'lesson_name': 'Bài 1', 'outcomes': ['Nhận biết dữ liệu.']}]},
                'questions': qs,
            }
            bank = root / 'bank.json'
            bank.write_text(json.dumps(bank_data, ensure_ascii=False))
            svc = BankService(bank, root)
            rev = svc.save_revision(dict(title='Đề cương 8', grade=8, question_ids=[f'MC{i}' for i in range(1, 30)] + ['ES1']))
            blueprint = [
                dict(lesson_code='B1', type='MC', level='Biết', count=28, points_per_question=0.25),
                dict(lesson_code='B1', type='ES', level='Vận dụng', count=1, points_per_question=3.0),
            ]
            ex = svc.generate_exam(dict(
                title='Đề giữ TL 100%', grade=8, exam_type='TX', duration=45,
                blueprint=blueprint, revision_id=rev['id'], seed='k8-es',
                similarity_percent=90, similarity_mode='exact', keep_es_in_revision=True,
            ))
            outside = [q for q in ex['questions'] if not q['in_revision']]
            self.assertEqual(len(outside), 2)
            self.assertTrue(all(q['type'] == 'MC' for q in outside))
            self.assertTrue(all(q['in_revision'] for q in ex['questions'] if q['type'] == 'ES'))

            ex_pts = svc.generate_exam(dict(
                title='Đề 9đ + 1đ TN', grade=8, exam_type='TX', duration=45,
                blueprint=blueprint, revision_id=rev['id'], seed='k8-pts',
                similarity_percent=90, similarity_mode='points', ability_points=1, keep_es_in_revision=True,
            ))
            outside_pts = [q for q in ex_pts['questions'] if not q['in_revision']]
            self.assertEqual(len(outside_pts), 4)
            self.assertTrue(all(q['type'] == 'MC' for q in outside_pts))
            self.assertAlmostEqual(sum(q['points'] for q in outside_pts), 1.0)
            self.assertTrue(all(q['in_revision'] for q in ex_pts['questions'] if q['type'] == 'ES'))


if __name__ == '__main__':
    unittest.main()
