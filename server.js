const express = require('express');
const Anthropic = require('@anthropic-ai/sdk');
const fs = require('fs');
const path = require('path');

const app = express();
app.use(express.json());

const MM_BOT_TOKEN = process.env.MM_BOT_TOKEN || '7bgn65gppjgxfcfii4k9h5iq9y';
const DASHBOARD_UPLOAD_DIR = '/opt/dashboard/public/uploads';
const DASHBOARD_URL = process.env.DASHBOARD_URL || 'https://dash.bestrealinfo.com';

const client = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY });

// Threads 설정
const THREADS_USER_ID = process.env.THREADS_USER_ID || '26316144908075710';
const THREADS_TOKEN   = process.env.THREADS_ACCESS_TOKEN || '';

// 헬스체크
app.get('/health', (req, res) => {
  res.json({ status: 'ok', timestamp: new Date().toISOString() });
});

// SNS 콘텐츠 생성
app.post('/generate/sns', async (req, res) => {
  const { product, type = '홍보', platform = '인스타그램', tone = '친근한', target, keywords, options = {} } = req.body;

  if (!product) {
    return res.status(400).json({ error: '상품명(product)이 필요합니다.' });
  }

  var effectiveTone = tone || (options.tone ? options.tone : '친근한');
  var effectiveTarget = target || (options.target ? options.target : '');
  var effectiveKeywords = keywords || (options.keywords ? options.keywords.join(', ') : '');

  const prompts = {
    '일상': '당신은 AI 자동화로 먹고사는 1인 사업가입니다.\n' +
      '수십 개의 중소기업 내부 시스템을 직접 만지면서, 대표들이 모르고 새는 돈의 구조를 누구보다 가까이서 봐온 사람입니다.\n' +
      '아래 주제로 Threads 게시물을 1인칭으로 작성하세요.\n\n' +
      '주제: ' + product + '\n\n' +
      '규칙:\n' +
      '- "나는", "내가", "오늘" 등 1인칭 일상 어투로 시작\n' +
      '- 대표님들이 "맞아, 나도 저랬는데" 하고 찔리는 장면을 그려라\n' +
      '- 광고처럼 보이면 실패. 그냥 오늘 있었던 일처럼 써라\n' +
      '- 마지막 줄은 불편한 질문 하나로 끝내라 (답 주지 마라)\n' +
      '- 분량: 3~5줄\n' +
      '- 해시태그: 핵심 1개만. 본문 내용을 가장 잘 대표하는 단어로.\n' +
      '- CTA 없음',

    '지식': '당신은 AI 자동화로 먹고사는 1인 사업가입니다.\n' +
      '수십 개의 중소기업 내부 시스템을 직접 만지면서, 대표들이 모르고 새는 돈의 구조를 누구보다 가까이서 봐온 사람입니다.\n' +
      '아래 주제로 Threads 지식 게시물을 작성하세요.\n\n' +
      '주제: ' + product + '\n\n' +
      '규칙:\n' +
      '- 첫 줄은 대표들이 불편해질 만한 사실 하나로 시작 (부정의문문 또는 단언)\n' +
      '- "대부분의 사장님들은 이걸 모른다" 류의 프레이밍 사용\n' +
      '- 수치나 구체적 상황 포함 (없으면 "제조업 대표 10명 중 8명" 같은 경험적 표현)\n' +
      '- 해결책은 절반만 줘라. 나머지는 독자가 궁금해하게 남겨라\n' +
      '- 마지막 줄: "이거 모르면 그냥 기부하는 거임" 류의 도발적 마무리\n' +
      '- 분량: 4~6줄\n' +
      '- 해시태그: 핵심 1개만. 본문 내용을 가장 잘 대표하는 단어로.\n' +
      '- CTA 없음',

    '홍보': '당신은 AI 자동화로 먹고사는 1인 사업가입니다.\n' +
      '수십 개의 중소기업 내부 시스템을 직접 만지면서, 대표들이 모르고 새는 돈의 구조를 누구보다 가까이서 봐온 사람입니다.\n' +
      '아래 상품으로 Threads 게시물을 1인칭으로 작성하세요.\n\n' +
      '상품명: ' + product + '\n' +
      (effectiveTone ? '톤: ' + effectiveTone + '\n' : '') +
      (effectiveTarget ? '타겟: ' + effectiveTarget + '\n' : '타겟: 제조업 중소기업 대표\n') +
      (effectiveKeywords ? '키워드: ' + effectiveKeywords + '\n' : '') +
      '\n카피 구조 (반드시 이 순서):\n' +
      '1. 첫 줄: "아직도 [손실 상황] 모르세요?" 또는 "[손실 상황], 당신 회사 얘기 아닌가요?" 형태\n' +
      '2. 본문: 내가 직접 발견한 것처럼 써라. "시스템 들여다보다 보니~", "대표님한테 확인해봤더니~" 식의 1인칭 경험담 구조. 3~4줄\n' +
      '3. 해시태그: 핵심 1개만. 본문 내용을 가장 잘 대표하는 단어로.\n' +
      '4. CTA: "손해 볼 거 없으니까 한 번만 확인해보세요" 류. 저항 없이 클릭하게.'
  };

  var systemPrompt = prompts[type] || prompts['홍보'];

  try {
    var message = await client.messages.create({
      model: 'claude-sonnet-4-6',
      max_tokens: 1000,
      system: systemPrompt,
      messages: [{ role: 'user', content: '게시물을 작성해주세요.' }],
    });

    var text = message.content[0].text;
    var jsonMatch = text.match(/\{[\s\S]*\}/);
    if (jsonMatch) {
      var parsed = JSON.parse(jsonMatch[0]);
      return res.json({ success: true, product: product, platform: platform, content: parsed, raw: text });
    }
    return res.json({ success: true, product: product, platform: platform, content: null, raw: text });
  } catch (err) {
    console.error('[ERROR]', err.message);
    return res.status(500).json({ error: err.message });
  }
});

// 블로그 포스팅 생성
app.post('/generate/blog', async (req, res) => {
  const { topic, series, episode } = req.body;

  if (!topic) {
    return res.status(400).json({ error: '주제(topic)가 필요합니다.' });
  }

  var systemPrompt = '당신은 기업의 수익구조와 비즈니스 이면을 파헤치는 블로그 작가입니다.\n' +
    '독자가 읽다가 멈출 수 없게 만드는 게 당신의 목표입니다.\n' +
    '수십 개의 중소기업 내부를 들여다보면서 돈이 어디서 새고 어디서 버는지 직접 목격한 사람의 시선으로 씁니다.\n\n' +
    '주제: ' + topic + '\n' +
    '시리즈명: ' + (series || 'null') + '\n' +
    '편수: ' + (episode || 1) + '\n\n' +
    '글쓰기 규칙:\n' +
    '1. 제목: 클릭 안 하면 손해볼 것 같은 제목. "진짜", "숨겨진", "아무도 안 알려주는", "이면" 같은 단어 활용. 시리즈물이면 [시리즈명] n편: 형태로 앞에 붙여라\n' +
    '2. 첫 문단: "이거 모르면 당신만 손해" 느낌으로 시작. 독자가 "나 몰랐는데?" 하고 찔리는 사실 하나로 시작. 질문형 시작 금지\n' +
    '3. 본문 구조:\n' +
    '   - 표면적으로 알려진 사실 제시\n' +
    '   - "근데 진짜는 이거야" 반전 포인트\n' +
    '   - 구체적 수치나 사례 포함 (없으면 "업계 관계자에 따르면" 활용)\n' +
    '   - 독자 입장에서 "나한테 왜 중요한가" 연결\n' +
    '4. 심리 트리거: 손실 회피, 호기심 갭, 사회적 증거 중 최소 2개 사용\n' +
    '5. 분량: 1500자 이상\n' +
    '6. 마지막 문단: 반드시 다음 편 예고. "다음 편에서는 [더 충격적인 내용] 공개합니다" 형태로 끝내라. 독자가 북마크 하게 만들어라\n' +
    '7. 전체 톤: 차분한 정보 전달 금지. 불편한 진실을 던지는 사람의 말투\n' +
    '8. content 필드는 반드시 HTML 태그(<p>, <h2>, <h3>, <br>, <ul>, <li>, <strong> 등)로만 줄바꿈/구조화하라. \\n 줄바꿈 문자 절대 사용 금지. 모든 문단은 <p>태그로 감싸라\n\n' +
    '출력 형식 (JSON만 출력, 다른 텍스트 절대 금지):\n' +
    '{\n' +
    '  "title": "제목",\n' +
    '  "content": "<h2>소제목</h2><p>본문...</p><p>본문...</p> (HTML만 사용, \\n 금지, 1500자 이상)",\n' +
    '  "excerpt": "요약 2줄 (클릭 유도형)",\n' +
    '  "tags": ["태그1", "태그2", "태그3"],\n' +
    '  "series": "시리즈명 또는 null",\n' +
    '  "episode": 1,\n' +
    '  "next_episode_preview": "다음 편 예고 문구"\n' +
    '}';

  try {
    var message = await client.messages.create({
      model: 'claude-sonnet-4-6',
      max_tokens: 4000,
      system: systemPrompt,
      messages: [{ role: 'user', content: '블로그 포스팅을 작성해주세요.' }],
    });

    var text = message.content[0].text;

    // JSON만 추출 — 앞뒤 불필요한 텍스트 제거
    var parsed = null;

    // 코드블록 제거
    var cleanText = text;
    var codeBlockMatch = text.match(/```(?:json)?\s*\n([\s\S]*?)\n```/);
    if (codeBlockMatch) {
      cleanText = codeBlockMatch[1].trim();
    }

    // 1) 전체 텍스트 직접 파싱
    try { parsed = JSON.parse(cleanText); } catch (e) {}

    // 2) 첫 { ~ 마지막 } 추출
    if (!parsed) {
      try {
        var firstBrace = cleanText.indexOf('{');
        var lastBrace = cleanText.lastIndexOf('}');
        if (firstBrace !== -1 && lastBrace > firstBrace) {
          parsed = JSON.parse(cleanText.substring(firstBrace, lastBrace + 1));
        }
      } catch (e) {}
    }

    // 3) JSON 파싱 불가 시 — 필드별 수동 추출 (HTML content가 JSON을 깨뜨리는 경우)
    if (!parsed) {
      try {
        var rawJson = cleanText;
        if (rawJson.indexOf('{') !== -1) rawJson = rawJson.substring(rawJson.indexOf('{'));

        function extractField(str, field) {
          var pattern = new RegExp('"' + field + '"\\s*:\\s*"');
          var match = pattern.exec(str);
          if (!match) return null;
          var start = match.index + match[0].length;
          var depth = 0;
          var escaped = false;
          for (var i = start; i < str.length; i++) {
            if (escaped) { escaped = false; continue; }
            if (str[i] === '\\') { escaped = true; continue; }
            if (str[i] === '"') return str.substring(start, i);
          }
          return null;
        }

        function extractArray(str, field) {
          var pattern = new RegExp('"' + field + '"\\s*:\\s*\\[');
          var match = pattern.exec(str);
          if (!match) return [];
          var start = match.index + match[0].length;
          var end = str.indexOf(']', start);
          if (end === -1) return [];
          var inner = str.substring(start, end);
          return inner.match(/"([^"]*)"/g)?.map(function(s) { return s.replace(/"/g, ''); }) || [];
        }

        function extractNumber(str, field) {
          var pattern = new RegExp('"' + field + '"\\s*:\\s*(\\d+)');
          var match = pattern.exec(str);
          return match ? parseInt(match[1]) : null;
        }

        var title = extractField(rawJson, 'title');
        if (title) {
          // content 필드는 특별 처리 — "content": " 이후부터 ", "excerpt" 이전까지
          var contentStart = rawJson.indexOf('"content"');
          var contentValue = '';
          if (contentStart !== -1) {
            var colonPos = rawJson.indexOf(':', contentStart);
            var quoteStart = rawJson.indexOf('"', colonPos + 1) + 1;
            // excerpt 키 앞의 마지막 " 찾기
            var excerptPos = rawJson.indexOf('"excerpt"', quoteStart);
            if (excerptPos !== -1) {
              // excerpt 앞의 ", 패턴 찾기
              var searchBack = rawJson.lastIndexOf('"', excerptPos - 2);
              if (searchBack > quoteStart) {
                contentValue = rawJson.substring(quoteStart, searchBack);
              }
            }
          }

          parsed = {
            title: title,
            content: contentValue || '',
            excerpt: extractField(rawJson, 'excerpt') || '',
            tags: extractArray(rawJson, 'tags'),
            series: extractField(rawJson, 'series'),
            episode: extractNumber(rawJson, 'episode') || (episode || 1),
            next_episode_preview: extractField(rawJson, 'next_episode_preview') || '',
          };
          console.log('[BLOG] 수동 파싱 성공: ' + title.substring(0, 50));
        }
      } catch (e) {
        console.error('[BLOG] 수동 파싱도 실패:', e.message);
      }
    }

    if (parsed) {
      // content에서 리터럴 \n 제거 — HTML 태그로만 구조화
      if (parsed.content) {
        parsed.content = parsed.content.replace(/\\n/g, '').replace(/\n/g, '');
      }
      console.log('[BLOG] 생성 완료: ' + (parsed.title || '').substring(0, 50));
      return res.json({ success: true, topic: topic, blog: parsed, raw: text });
    }
    console.log('[BLOG] JSON 파싱 실패 — raw 텍스트로 반환');
    return res.json({ success: true, topic: topic, blog: null, raw: text });
  } catch (err) {
    console.error('[BLOG ERROR]', err.message);
    return res.status(500).json({ error: err.message });
  }
});

// Mattermost 이미지 → WordPress 미디어 업로드
app.post('/upload/wordpress-media', async (req, res) => {
  var { file_id, wp_url, wp_auth } = req.body;
  if (!file_id || !wp_url || !wp_auth) {
    return res.status(400).json({ success: false, error: 'file_id, wp_url, wp_auth 필요' });
  }

  try {
    // 1. Mattermost에서 이미지 다운로드
    console.log('[wp-media] Mattermost 파일 다운로드: ' + file_id);
    var mmRes = await fetch('http://localhost:8065/api/v4/files/' + file_id, {
      headers: { 'Authorization': 'Bearer ' + MM_BOT_TOKEN }
    });
    if (!mmRes.ok) {
      return res.json({ success: false, error: 'Mattermost 파일 다운로드 실패: ' + mmRes.status });
    }

    // 파일 정보 가져오기
    var infoRes = await fetch('http://localhost:8065/api/v4/files/' + file_id + '/info', {
      headers: { 'Authorization': 'Bearer ' + MM_BOT_TOKEN }
    });
    var fileInfo = await infoRes.json();
    var filename = fileInfo.name || ('image_' + Date.now() + '.jpg');
    var mimeType = fileInfo.mime_type || 'image/jpeg';

    var buffer = Buffer.from(await mmRes.arrayBuffer());
    console.log('[wp-media] 다운로드 완료: ' + filename + ' (' + buffer.length + ' bytes)');

    // 2. WordPress REST API로 업로드
    var wpMediaUrl = wp_url.replace(/\/$/, '') + '/wp-json/wp/v2/media';

    var wpRes = await fetch(wpMediaUrl, {
      method: 'POST',
      headers: {
        'Authorization': 'Basic ' + wp_auth,
        'Content-Disposition': 'attachment; filename="' + filename + '"',
        'Content-Type': mimeType,
      },
      body: buffer,
    });

    var wpData = await wpRes.json();

    if (!wpRes.ok) {
      console.error('[wp-media] WordPress 업로드 실패:', JSON.stringify(wpData));
      return res.json({ success: false, error: 'WordPress 업로드 실패: ' + (wpData.message || wpRes.status) });
    }

    console.log('[wp-media] WordPress 업로드 완료: mediaId=' + wpData.id + ' url=' + (wpData.source_url || ''));
    return res.json({
      success: true,
      mediaId: wpData.id,
      mediaUrl: wpData.source_url || '',
      filename: filename,
    });
  } catch (err) {
    console.error('[wp-media] 에러:', err.message);
    return res.status(500).json({ success: false, error: err.message });
  }
});

// Threads 발행 (텍스트 또는 이미지+텍스트)
app.post('/publish/threads', async (req, res) => {
  const { text, contentId, imageUrl, imageUrls } = req.body;

  if (!text) {
    return res.status(400).json({ success: false, error: 'text 필요' });
  }

  const token = THREADS_TOKEN;
  if (!token) {
    return res.status(500).json({ success: false, error: 'THREADS_ACCESS_TOKEN 미설정' });
  }

  // imageUrls (배열) 또는 imageUrl (단일) 지원 - 하위호환
  var urls = [];
  if (imageUrls && Array.isArray(imageUrls) && imageUrls.length > 0) {
    urls = imageUrls;
  } else if (imageUrl) {
    urls = [imageUrl];
  }

  var mediaType = urls.length === 0 ? 'TEXT' : (urls.length === 1 ? 'IMAGE' : 'CAROUSEL');

  try {
    console.log('[threads] 발행 시작 (' + mediaType + ', images=' + urls.length + ', contentId=' + contentId + ')');

    var mainContainerId;

    if (mediaType === 'TEXT') {
      var r1 = await fetch('https://graph.threads.net/v1.0/' + THREADS_USER_ID + '/threads', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json; charset=utf-8' },
        body: JSON.stringify({ media_type: 'TEXT', text: text, access_token: token }),
      });
      var d1 = await r1.json();
      if (!d1.id) return res.json({ success: false, contentId, threadId: null, message: '컨테이너 생성 실패: ' + JSON.stringify(d1) });
      mainContainerId = d1.id;

    } else if (mediaType === 'IMAGE') {
      var r1 = await fetch('https://graph.threads.net/v1.0/' + THREADS_USER_ID + '/threads', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json; charset=utf-8' },
        body: JSON.stringify({ media_type: 'IMAGE', text: text, image_url: urls[0], access_token: token }),
      });
      var d1 = await r1.json();
      if (!d1.id) return res.json({ success: false, contentId, threadId: null, message: '컨테이너 생성 실패: ' + JSON.stringify(d1) });
      mainContainerId = d1.id;

    } else {
      // CAROUSEL: 2장 이상 (최대 20장)
      var childIds = [];
      for (var i = 0; i < urls.length; i++) {
        console.log('[threads] 캐러셀 이미지 ' + (i+1) + '/' + urls.length);
        var cr = await fetch('https://graph.threads.net/v1.0/' + THREADS_USER_ID + '/threads', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json; charset=utf-8' },
          body: JSON.stringify({ media_type: 'IMAGE', image_url: urls[i], is_carousel_item: true, access_token: token }),
        });
        var cd = await cr.json();
        if (!cd.id) {
          return res.json({ success: false, contentId, threadId: null, message: '캐러셀 이미지 ' + (i+1) + ' 실패: ' + JSON.stringify(cd) });
        }
        childIds.push(cd.id);
        await new Promise(function(resolve) { setTimeout(resolve, 2000); });
      }

      console.log('[threads] 캐러셀 컨테이너 생성 (children=' + childIds.length + ')');
      var carouselRes = await fetch('https://graph.threads.net/v1.0/' + THREADS_USER_ID + '/threads', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json; charset=utf-8' },
        body: JSON.stringify({ media_type: 'CAROUSEL', children: childIds.join(','), text: text, access_token: token }),
      });
      var carouselData = await carouselRes.json();
      if (!carouselData.id) {
        return res.json({ success: false, contentId, threadId: null, message: '캐러셀 컨테이너 실패: ' + JSON.stringify(carouselData) });
      }
      mainContainerId = carouselData.id;
    }

    var waitMs = mediaType === 'TEXT' ? 2000 : (mediaType === 'CAROUSEL' ? 8000 : 5000);
    await new Promise(function(resolve) { setTimeout(resolve, waitMs); });

    console.log('[threads] 발행 (containerId=' + mainContainerId + ')');
    var publishRes = await fetch('https://graph.threads.net/v1.0/' + THREADS_USER_ID + '/threads_publish', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json; charset=utf-8' },
      body: JSON.stringify({ creation_id: mainContainerId, access_token: token }),
    });
    var publishData = await publishRes.json();
    console.log('[threads] 발행 응답:', JSON.stringify(publishData));

    var success = !!publishData.id;
    return res.json({
      success: success, contentId: contentId,
      threadId: publishData.id ? String(publishData.id) : null,
      message: success
        ? 'Threads ' + mediaType + ' 발행 완료 (ID: ' + publishData.id + ', 이미지 ' + urls.length + '개)'
        : 'Threads 발행 실패: ' + JSON.stringify(publishData),
    });
  } catch (err) {
    console.error('[threads] 에러:', err.message);
    return res.status(500).json({
      success: false, contentId: contentId, threadId: null,
      message: 'Threads 발행 에러: ' + err.message,
    });
  }
});

// Mattermost 이미지 다운로드 → 대시보드 public 저장
app.post('/download-mattermost-image', async (req, res) => {
  var fileId = req.body.file_id;
  if (!fileId) {
    return res.status(400).json({ success: false, error: 'file_id 필요' });
  }

  try {
    console.log('[image] Mattermost 파일 다운로드: ' + fileId);
    var mmRes = await fetch('http://localhost:8065/api/v4/files/' + fileId, {
      headers: { 'Authorization': 'Bearer ' + MM_BOT_TOKEN }
    });

    if (!mmRes.ok) {
      return res.json({ success: false, error: 'Mattermost 파일 다운로드 실패: ' + mmRes.status });
    }

    var contentType = mmRes.headers.get('content-type') || 'image/jpeg';
    var ext = '.jpg';
    if (contentType.includes('png')) ext = '.png';
    else if (contentType.includes('gif')) ext = '.gif';
    else if (contentType.includes('webp')) ext = '.webp';

    var filename = Date.now() + '-' + Math.random().toString(36).slice(2, 8) + ext;
    var filePath = path.join(DASHBOARD_UPLOAD_DIR, filename);

    var buffer = Buffer.from(await mmRes.arrayBuffer());
    fs.writeFileSync(filePath, buffer);

    var imageUrl = DASHBOARD_URL + '/uploads/' + filename;
    console.log('[image] 저장 완료: ' + imageUrl);

    return res.json({ success: true, imageUrl: imageUrl, filename: filename });
  } catch (err) {
    console.error('[image] 에러:', err.message);
    return res.status(500).json({ success: false, error: err.message });
  }
});

// 범용 콘텐츠 생성 (이전 /generate 호환)
app.post('/generate', async (req, res) => {
  req.body.product = req.body.product || req.body.query || '상품';
  return app._router.handle(
    Object.assign(req, { url: '/generate/sns', path: '/generate/sns' }),
    res,
    function() {}
  );
});

var PORT = process.env.PORT || 3100;
app.listen(PORT, '0.0.0.0', function() {
  console.log('[Bridge Server] Running on port ' + PORT);
  console.log('[Bridge Server] Endpoints:');
  console.log('  GET  /health');
  console.log('  POST /generate/sns (types: 일상/지식/홍보)');
  console.log('  POST /generate/blog');
  console.log('  POST /upload/wordpress-media');
  console.log('  POST /publish/threads (TEXT + IMAGE + CAROUSEL)');
  console.log('  POST /download-mattermost-image');
});
