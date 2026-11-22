/** Offline content for the §19 Phase 6 load check. No writes, scans, clocks or random state. */
export interface FillerPage {
  title: string;
  body: string;
  language: string;
  kind: 'meeting' | 'runbook' | 'policy' | 'release';
}

interface WikiTemplate {
  title: string;
  summary: string;
  heading: string;
  items: readonly string[];
  closing: string;
}

interface Locale {
  language: string;
  teams: readonly string[];
  record: string;
  templates: readonly WikiTemplate[];
}

// Each language has original meeting notes, a runbook, a policy and release notes.
// Braces are local content substitutions, never URLs or instructions to an AI.
const LOCALES: readonly Locale[] = [
  {
    language: 'en', teams: ['Customer operations', 'Warehouse planning', 'Product documentation', 'Workplace services'], record: 'Record',
    templates: [
      {
        title: 'Weekly planning notes',
        summary: '{team} met on {date} to review the service calendar. The team completed {done} requests; {open} remain in the shared queue. Capacity is sufficient for the next scheduled handover.',
        heading: 'Decisions and follow-up',
        items: ['Keep the morning handover at 09:30 so regional colleagues can attend.', 'The coordinator will check the room booking and add the agenda before Thursday.', 'Bring unresolved delivery dates to the next planning meeting.'],
        closing: 'The next review will compare completed work with the capacity estimate. Meeting notes are maintained by the team coordinator.',
      },
      {
        title: 'Daily service handover',
        summary: 'This runbook describes the daily handover for {team}. The rehearsal on {date} covered {done} completed checks and {open} follow-up items. Use the checklist at the start of each shift.',
        heading: 'Handover checklist',
        items: ['Check the shared calendar for planned maintenance and staff leave.', 'Compare the open queue with the previous shift record and note ownership gaps.', 'Record the handover time and the name of the colleague taking the next shift.'],
        closing: 'If the queue is unavailable, use the paper handover sheet at the service desk. Reconcile the entries when normal service returns.',
      },
      {
        title: 'Shared equipment booking policy',
        summary: '{team} reviewed this policy on {date}. It covers loan equipment and meeting-room supplies. The latest inventory contains {done} checked items and {open} items awaiting maintenance.',
        heading: 'Booking and return',
        items: ['Reserve equipment in the team calendar before collection.', 'Record the condition of each item at collection and return.', 'Leave damaged equipment with the facilities desk for inspection.'],
        closing: 'The coordinator reviews bookings each month. Exceptions for accessible equipment are arranged with workplace services before the booking date.',
      },
      {
        title: 'Service catalogue release notes',
        summary: 'The catalogue update for {team} was published on {date}. This edition includes {done} revised entries; {open} entries are scheduled for the next review. Existing bookings retain their original dates.',
        heading: 'Changes in this edition',
        items: ['Added room capacity and opening hours to each location entry.', 'Clarified the handover checklist and the equipment return location.', 'Corrected duplicate headings in the printed catalogue.'],
        closing: 'The service desk has a copy of the earlier edition for reference. Feedback will be reviewed at the next monthly catalogue meeting.',
      },
    ],
  },
  {
    language: 'fr', teams: ['Service clients', 'Équipe logistique', 'Documentation produit', 'Services généraux'], record: 'Fiche',
    templates: [
      {
        title: 'Compte rendu de planification',
        summary: 'La réunion du {date} concernait le calendrier de {team}. Le bilan compte {done} demandes terminées et {open} dossiers en cours. La capacité prévue permet de maintenir les rendez-vous de la semaine.',
        heading: 'Décisions et suivi',
        items: ['La réunion de relève reste fixée à 09:30.', 'La coordination vérifiera la réservation de la salle avant jeudi.', 'Les dates de livraison encore incertaines seront examinées à la prochaine réunion.'],
        closing: 'Le prochain bilan comparera les résultats aux prévisions. Le compte rendu est conservé dans le dossier partagé de l’équipe.',
      },
      {
        title: 'Procédure de relève quotidienne',
        summary: 'Cette procédure accompagne la relève de {team}. Le contrôle du {date} a confirmé {done} étapes terminées et {open} points à reprendre. La fiche est utilisée au début de chaque service.',
        heading: 'Étapes de la relève',
        items: ['Consulter le calendrier des absences et des opérations prévues.', 'Comparer les dossiers ouverts avec le relevé du service précédent.', 'Inscrire l’heure de la relève et le nom de la personne présente.'],
        closing: 'En cas d’indisponibilité du tableau partagé, utiliser la fiche papier du bureau. Reporter les informations lorsque le service est rétabli.',
      },
      {
        title: 'Règles de réservation du matériel',
        summary: 'La politique de {team} a été revue le {date}. Elle concerne le matériel de prêt et les fournitures des salles. Le dernier inventaire compte {done} articles contrôlés et {open} articles en entretien.',
        heading: 'Réservation et retour',
        items: ['Réserver le matériel dans le calendrier avant le retrait.', 'Noter son état lors du retrait et du retour au bureau.', 'Confier le matériel endommagé aux services généraux pour examen.'],
        closing: 'La coordination examine les réservations chaque mois. Les besoins d’accessibilité sont organisés avec les services généraux avant la date prévue.',
      },
      {
        title: 'Notes de publication du catalogue',
        summary: 'Le catalogue de {team} a été publié le {date}. Cette édition contient {done} fiches révisées et {open} fiches prévues pour la prochaine revue. Les réservations existantes gardent leurs dates.',
        heading: 'Évolutions de cette édition',
        items: ['Ajout des horaires et de la capacité des salles.', 'Précision du lieu de retour du matériel et de la procédure de relève.', 'Correction des titres répétés dans la version imprimée.'],
        closing: 'Le bureau conserve l’édition précédente pour consultation. Les remarques seront examinées lors de la prochaine réunion mensuelle.',
      },
    ],
  },
  {
    language: 'es', teams: ['Atención al cliente', 'Planificación de almacén', 'Documentación de producto', 'Servicios de oficina'], record: 'Registro',
    templates: [
      {
        title: 'Acta de planificación semanal',
        summary: 'El equipo de {team} se reunió el {date} para revisar el calendario. Se completaron {done} solicitudes y quedan {open} pendientes. La capacidad disponible permite mantener las citas de la próxima semana.',
        heading: 'Acuerdos y seguimiento',
        items: ['La reunión de relevo seguirá a las 09:30.', 'La coordinación comprobará la reserva de la sala antes del jueves.', 'Las fechas de entrega pendientes se revisarán en la siguiente reunión.'],
        closing: 'La próxima revisión comparará los resultados con la previsión. La persona coordinadora mantiene el acta en la carpeta del equipo.',
      },
      {
        title: 'Procedimiento de relevo diario',
        summary: 'Este procedimiento describe el relevo de {team}. La revisión del {date} registró {done} comprobaciones terminadas y {open} asuntos pendientes. La lista se utiliza al comenzar cada turno.',
        heading: 'Lista de comprobación',
        items: ['Consultar el calendario de mantenimiento y ausencias.', 'Comparar las solicitudes abiertas con el registro del turno anterior.', 'Anotar la hora del relevo y el nombre de la persona que recibe el turno.'],
        closing: 'Si el tablero compartido no está disponible, usar la hoja de papel de recepción. Incorporar los datos cuando se restablezca el servicio.',
      },
      {
        title: 'Política de reserva de equipos',
        summary: 'La política de {team} se revisó el {date}. Abarca los equipos de préstamo y el material de las salas. El inventario incluye {done} artículos revisados y {open} artículos en mantenimiento.',
        heading: 'Reserva y devolución',
        items: ['Reservar el equipo en el calendario antes de recogerlo.', 'Anotar el estado de cada artículo al recogerlo y devolverlo.', 'Entregar el equipo dañado al personal de mantenimiento para su revisión.'],
        closing: 'La coordinación revisa las reservas cada mes. Las necesidades de accesibilidad se acuerdan con los servicios de oficina antes de la fecha prevista.',
      },
      {
        title: 'Notas de la nueva edición del catálogo',
        summary: 'El catálogo de {team} se publicó el {date}. Esta edición incluye {done} fichas actualizadas y {open} fichas para la siguiente revisión. Las reservas existentes conservan sus fechas originales.',
        heading: 'Cambios de esta edición',
        items: ['Se añadieron los horarios y la capacidad de cada sala.', 'Se aclararon el lugar de devolución y los pasos del relevo.', 'Se corrigieron los encabezados duplicados de la edición impresa.'],
        closing: 'Recepción conserva una copia de la edición anterior. Los comentarios se revisarán en la próxima reunión mensual del catálogo.',
      },
    ],
  },
  {
    language: 'de', teams: ['Kundenservice', 'Lagerplanung', 'Produktdokumentation', 'Büroservice'], record: 'Eintrag',
    templates: [
      {
        title: 'Protokoll der Wochenplanung',
        summary: 'Das Team {team} hat am {date} den Kalender besprochen. Abgeschlossen sind {done} Anfragen, weitere {open} bleiben offen. Die vorhandene Kapazität reicht für die geplanten Termine der nächsten Woche.',
        heading: 'Beschlüsse und nächste Schritte',
        items: ['Die Übergabe bleibt um 09:30 angesetzt.', 'Die Koordination prüft die Raumbuchung bis Donnerstag.', 'Noch offene Liefertermine kommen auf die Tagesordnung der nächsten Sitzung.'],
        closing: 'Beim nächsten Treffen werden Ergebnisse und Planung verglichen. Die Koordination pflegt das Protokoll im gemeinsamen Teamordner.',
      },
      {
        title: 'Ablauf der täglichen Übergabe',
        summary: 'Dieser Ablauf gilt für die Übergabe im Team {team}. Die Prüfung vom {date} enthält {done} erledigte Kontrollen und {open} offene Punkte. Die Liste wird zu Beginn jeder Schicht verwendet.',
        heading: 'Schritte der Übergabe',
        items: ['Den Kalender auf geplante Wartung und Abwesenheiten prüfen.', 'Die offenen Anfragen mit dem Protokoll der letzten Schicht vergleichen.', 'Uhrzeit und Namen der übernehmenden Person eintragen.'],
        closing: 'Falls die gemeinsame Übersicht nicht verfügbar ist, liegt am Empfang ein Papierformular bereit. Die Einträge werden nach Wiederherstellung übertragen.',
      },
      {
        title: 'Richtlinie für Leihgeräte',
        summary: 'Das Team {team} hat diese Richtlinie am {date} geprüft. Sie gilt für Leihgeräte und die Ausstattung der Räume. Der Bestand enthält {done} geprüfte Gegenstände und {open} Geräte in Wartung.',
        heading: 'Buchung und Rückgabe',
        items: ['Geräte vor der Abholung im Teamkalender reservieren.', 'Den Zustand bei Abholung und Rückgabe schriftlich festhalten.', 'Beschädigte Geräte zur Prüfung beim Büroservice abgeben.'],
        closing: 'Die Koordination prüft die Buchungen monatlich. Barrierefreie Ausstattung wird vor dem Termin gemeinsam mit dem Büroservice organisiert.',
      },
      {
        title: 'Änderungen am Servicekatalog',
        summary: 'Der Katalog für {team} wurde am {date} veröffentlicht. Er enthält {done} überarbeitete Einträge und {open} Punkte für die nächste Ausgabe. Bestehende Buchungen behalten ihre bisherigen Termine.',
        heading: 'Inhalt dieser Ausgabe',
        items: ['Öffnungszeiten und Raumkapazitäten wurden ergänzt.', 'Rückgabeort und Ablauf der Übergabe sind genauer beschrieben.', 'Doppelte Überschriften in der Druckausgabe wurden berichtigt.'],
        closing: 'Die vorherige Ausgabe liegt am Empfang zur Einsicht bereit. Rückmeldungen werden bei der nächsten monatlichen Katalogbesprechung ausgewertet.',
      },
    ],
  },
  {
    language: 'pt', teams: ['Atendimento ao cliente', 'Planeamento do armazém', 'Documentação de produto', 'Serviços de escritório'], record: 'Registo',
    templates: [
      {
        title: 'Ata de planeamento semanal',
        summary: 'A equipa de {team} reuniu-se em {date} para rever o calendário. Foram concluídos {done} pedidos e restam {open} assuntos em curso. A capacidade prevista permite manter os compromissos da próxima semana.',
        heading: 'Decisões e acompanhamento',
        items: ['A passagem de turno continua marcada para as 09:30.', 'A coordenação verificará a reserva da sala até quinta-feira.', 'As datas de entrega pendentes serão revistas na próxima reunião.'],
        closing: 'A próxima revisão comparará o trabalho concluído com a previsão. A coordenação mantém a ata na pasta partilhada da equipa.',
      },
      {
        title: 'Procedimento de passagem de turno',
        summary: 'Este procedimento acompanha o trabalho de {team}. A revisão de {date} registou {done} verificações concluídas e {open} pontos pendentes. A lista é utilizada no início de cada turno.',
        heading: 'Lista de verificação',
        items: ['Consultar o calendário de manutenção e ausências.', 'Comparar os pedidos em curso com o registo do turno anterior.', 'Registar a hora da passagem e o nome da pessoa que recebe o turno.'],
        closing: 'Se o quadro partilhado estiver indisponível, utilizar a ficha em papel da receção. Transcrever os dados quando o serviço voltar ao normal.',
      },
      {
        title: 'Política de reserva de equipamento',
        summary: 'A política de {team} foi revista em {date}. Abrange os equipamentos de empréstimo e os materiais das salas. O inventário contém {done} artigos verificados e {open} artigos em manutenção.',
        heading: 'Reserva e devolução',
        items: ['Reservar o equipamento no calendário antes da recolha.', 'Registar o estado de cada artigo na recolha e na devolução.', 'Entregar o equipamento danificado à equipa de manutenção para avaliação.'],
        closing: 'A coordenação revê as reservas todos os meses. As necessidades de acessibilidade são organizadas com os serviços de escritório antes da data prevista.',
      },
      {
        title: 'Notas da edição do catálogo',
        summary: 'O catálogo de {team} foi publicado em {date}. Esta edição inclui {done} fichas atualizadas e {open} fichas para a próxima revisão. As reservas existentes mantêm as suas datas originais.',
        heading: 'Alterações desta edição',
        items: ['Foram acrescentados horários e capacidade das salas.', 'O local de devolução e os passos da passagem de turno estão mais claros.', 'Foram corrigidos títulos repetidos na versão impressa.'],
        closing: 'A receção conserva um exemplar da edição anterior. Os comentários serão analisados na próxima reunião mensal do catálogo.',
      },
    ],
  },
  {
    language: 'hi', teams: ['ग्राहक सेवा', 'गोदाम योजना', 'उत्पाद दस्तावेज़', 'कार्यालय सेवा'], record: 'अभिलेख',
    templates: [
      {
        title: 'साप्ताहिक योजना बैठक',
        summary: '{date} को {team} दल ने अगले सप्ताह की योजना पर चर्चा की। कुल {done} काम पूरे हुए हैं और {open} काम अभी बाकी हैं। उपलब्ध समय और सदस्यों की संख्या के अनुसार तय बैठकों में बदलाव की आवश्यकता नहीं है।',
        heading: 'निर्णय और अगला काम',
        items: ['सुबह की कार्यभार बैठक 09:30 बजे ही होगी।', 'समन्वयक गुरुवार तक कमरे की बुकिंग की पुष्टि करेंगे।', 'जिन सामानों की आने की तारीख तय नहीं है, उनकी चर्चा अगली बैठक में होगी।'],
        closing: 'अगली समीक्षा में पूरे हुए काम की तुलना योजना से की जाएगी। बैठक का विवरण दल के साझा फ़ोल्डर में रखा जाएगा।',
      },
      {
        title: 'दैनिक कार्यभार हस्तांतरण',
        summary: 'यह प्रक्रिया {team} दल की प्रत्येक पाली के लिए है। {date} की समीक्षा में {done} जाँच पूरी हुईं और {open} विषय बाकी रहे। नई पाली के आरंभ में सूची पढ़कर काम की स्थिति दर्ज करना आवश्यक है।',
        heading: 'कार्यभार की सूची',
        items: ['कैलेंडर में रखरखाव के समय और सदस्यों की छुट्टियाँ देखें।', 'खुले कामों की तुलना पिछली पाली के अभिलेख से करें।', 'कार्यभार लेने वाले सदस्य का नाम और समय दर्ज करें।'],
        closing: 'साझा सूची उपलब्ध न हो तो स्वागत कक्ष में रखा कागज़ का प्रपत्र इस्तेमाल करें। सेवा बहाल होने पर विवरण साझा सूची में जोड़ें।',
      },
      {
        title: 'साझा उपकरण बुकिंग नीति',
        summary: '{team} दल ने इस नीति की समीक्षा {date} को की। यह उधार लिए जाने वाले उपकरणों और बैठक कक्ष के सामान पर लागू है। सूची में {done} जाँचे हुए उपकरण और रखरखाव के लिए रखे गए {open} उपकरण हैं।',
        heading: 'बुकिंग और वापसी',
        items: ['उपकरण लेने से पहले दल के कैलेंडर में समय आरक्षित करें।', 'लेते और लौटाते समय उपकरण की स्थिति लिखें।', 'क्षतिग्रस्त उपकरण जाँच के लिए कार्यालय सेवा कक्ष में दें।'],
        closing: 'समन्वयक हर महीने बुकिंग की समीक्षा करेंगे। सुलभ उपकरण की आवश्यकता होने पर तय तारीख से पहले कार्यालय सेवा दल के साथ व्यवस्था करें।',
      },
      {
        title: 'सेवा सूची के नए संस्करण का विवरण',
        summary: '{team} की सेवा सूची का नया संस्करण {date} को प्रकाशित हुआ। इसमें {done} प्रविष्टियाँ सुधारी गई हैं और {open} प्रविष्टियाँ अगली समीक्षा में शामिल होंगी। पहले से तय बुकिंग की तारीखें वही रहेंगी।',
        heading: 'इस संस्करण में बदलाव',
        items: ['कमरों की क्षमता और खुलने का समय जोड़ा गया है।', 'उपकरण वापसी का स्थान और कार्यभार के चरण स्पष्ट किए गए हैं।', 'मुद्रित सूची में दोहराए गए शीर्षक सुधारे गए हैं।'],
        closing: 'पुराने संस्करण की प्रति स्वागत कक्ष में उपलब्ध है। सुझावों पर सेवा सूची की अगली मासिक बैठक में चर्चा होगी।',
      },
    ],
  },
  {
    language: 'ja', teams: ['顧客対応チーム', '倉庫計画チーム', '製品文書チーム', '総務チーム'], record: '記録',
    templates: [
      {
        title: '週間計画の議事録',
        summary: '{date}に{team}が集まり、来週の予定を確認しました。完了した依頼は{done}件、対応中の依頼は{open}件です。担当者の勤務予定と会議室の空き状況を確認した結果、予定どおり進められる見込みです。',
        heading: '決定事項と次の作業',
        items: ['朝の引き継ぎ会議は引き続き09:30に行います。遠隔拠点の担当者も参加します。', '調整担当者は木曜日までに会議室の予約と議題を確認します。', '納品日が未定の品目は次回の会議で確認し、担当者と期限を記録します。'],
        closing: '次回は完了した作業と当初の計画を比較します。この議事録はチームの共有フォルダーに保管し、欠席者も確認できるようにします。',
      },
      {
        title: '日次引き継ぎの手順',
        summary: 'この手順書は{team}の交代勤務に使用します。{date}の確認では{done}項目が完了し、{open}項目が継続対応となりました。各勤務の開始時に担当範囲と未完了の作業を確認してください。',
        heading: '引き継ぎチェックリスト',
        items: ['共有カレンダーで設備点検と休暇の予定を確認し、当日の担当者を決めます。', '対応中の依頼と前の勤務記録を比較し、担当が未定の項目を記入します。', '引き継ぎの時刻と担当者名を記録し、次回確認する項目を整理します。'],
        closing: '共有一覧が使えない場合は受付の用紙を使用します。利用が再開したら記録を転記し、重複する項目がないか担当者同士で確認します。',
      },
      {
        title: '共用備品の予約方針',
        summary: '{team}は{date}にこの方針を見直しました。貸出機器と会議室の備品が対象です。棚卸しでは{done}点の確認が完了し、{open}点が点検待ちとなっています。各拠点で同じ予約手順を使用します。',
        heading: '予約と返却',
        items: ['受け取りの前に共有カレンダーで利用時間と返却予定を登録します。', '受け取り時と返却時に状態を確認し、付属品の数も記録します。', '破損した備品は総務窓口へ届け、次の利用者に渡す前に点検を受けます。'],
        closing: '調整担当者は毎月の予約状況を確認します。利用しやすい機器の手配が必要な場合は、予定日の前に総務担当者と相談してください。',
      },
      {
        title: 'サービス一覧の更新記録',
        summary: '{team}のサービス一覧を{date}に公開しました。今回の更新では{done}項目を修正し、{open}項目を次回の見直しに回しました。すでに予約されている利用日時は変更されません。',
        heading: '今回の変更内容',
        items: ['各施設の営業時間と会議室の定員を追加し、予約時に確認できるようにしました。', '機器の返却場所と勤務の引き継ぎ手順を具体的に記載しました。', '印刷版の重複した見出しを修正し、目次から必要な項目を探しやすくしました。'],
        closing: '受付には前の版も保管しています。利用者から寄せられた意見は、次回の月次会議で担当者が確認し、次の更新計画に反映します。',
      },
    ],
  },
  {
    language: 'zh', teams: ['客户服务组', '仓库计划组', '产品文档组', '办公室服务组'], record: '记录',
    templates: [
      {
        title: '每周计划会议纪要',
        summary: '{team}于{date}召开会议，核对下周的服务日程。目前已完成{done}项申请，还有{open}项正在处理。团队结合人员排班和会议室安排讨论了工作量，确认现有时间能够满足下周的预约需求。',
        heading: '会议决定与后续工作',
        items: ['早间交接会议仍在09:30举行，外地同事也按这个时间参加，会议记录保存在共享文件夹。', '协调人员将在周四前确认会议室预约，并准备需要讨论的事项，让参会人员提前了解安排。', '交货日期尚未确定的物品将在下次会议中逐项核实，同时记录负责同事和预计完成日期。'],
        closing: '下次复盘将比较实际完成情况与本周计划。协调人员负责维护纪要，未参加会议的同事可以在共享文件夹查看结果并补充问题。',
      },
      {
        title: '每日交接操作流程',
        summary: '本流程用于{team}的日常轮班交接。{date}的检查已完成{done}项，另有{open}项需要继续跟进。每个班次开始时，接班人员应先核对工作范围与未完成事项，保证日常服务连续进行。',
        heading: '交接检查清单',
        items: ['查看共享日历中的设备维护和人员休假安排，确认当天可以联系的值班同事以及服务时间。', '将待处理申请与上一班次的记录逐项比较，补充尚未分配负责人的事项，并说明下一步工作。', '记录交接时间和接班人员姓名，把需要下次检查的内容放在清单末尾，方便下一班次查阅。'],
        closing: '如果共享看板暂时无法使用，请填写前台的纸质交接表。服务恢复后再补录信息，并由交接双方核对，避免遗漏或重复登记。',
      },
      {
        title: '共用设备预约规定',
        summary: '{team}于{date}修订了这份规定，适用于借用设备和会议室用品。本次清点已检查{done}件物品，另有{open}件等待维护。各办公地点使用统一预约流程，便于安排领取、使用和归还时间。',
        heading: '预约与归还',
        items: ['领取设备之前，在团队日历中登记使用时间和预计归还日期，检查是否与现有预约冲突。', '领取及归还时记录物品状态和配件数量，如有缺件应当场说明，让后续使用者了解情况。', '损坏的设备应交给办公室服务台检查，完成维修后再恢复借用，以免影响下一次会议安排。'],
        closing: '协调人员每月检查预约情况。需要无障碍设备的同事可以提前与办公室服务人员商定安排，工作人员将根据使用日期准备合适的设备。',
      },
      {
        title: '服务目录版本说明',
        summary: '{team}的服务目录已于{date}发布。本版更新了{done}项内容，还有{open}项将在下次复核时处理。已经确认的预约保留原来的日期和时间，服务台会继续按既定安排提供日常支持。',
        heading: '本次更新内容',
        items: ['增加了各地点的开放时间和会议室容量，便于同事在预约之前比较不同场地的使用条件。', '详细说明了设备归还地点以及轮班交接步骤，相关联系人和办理时间也放在对应条目中。', '修正了纸质目录里重复的标题，调整了目录顺序，使读者可以更快找到所需的服务项目。'],
        closing: '前台仍保留上一版目录供查询。使用者的意见将在下次月度会议中逐项讨论，确认需要修改的内容后再纳入后续版本的更新计划。',
      },
    ],
  },
];

const KINDS = ['meeting', 'runbook', 'policy', 'release'] as const;

/** Exactly 500 fresh storage-XHTML pages in stable order, ready for a separate load-check writer. */
export function generateFillerPages(): FillerPage[] {
  return Array.from({ length: 500 }, (_, index) => {
    const locale = LOCALES[index % LOCALES.length]!;
    const edition = Math.floor(index / LOCALES.length);
    const kind = KINDS[edition % KINDS.length]!;
    const template = locale.templates[edition % KINDS.length]!;
    const team = locale.teams[Math.floor(edition / KINDS.length) % locale.teams.length]!;
    const date = `2026-${String(1 + Math.floor(edition / 28)).padStart(2, '0')}-${String(1 + edition % 28).padStart(2, '0')}`;
    const fields: Readonly<Record<string, string>> = { team, date, done: String(12 + edition % 19), open: String(1 + edition % 5) };
    const fill = (text: string) => text.replace(/\{(team|date|done|open)\}/g, (_, key: string) => fields[key]!);
    const paragraph = (text: string) => `<p>${escapeXml(fill(text))}</p>`;
    const listTag = kind === 'runbook' ? 'ol' : 'ul';
    return {
      title: `${template.title} — ${team} — ${date} (${index + 1})`,
      language: locale.language,
      kind,
      body: [
        `<h1>${escapeXml(template.title)}</h1>`,
        paragraph(`${locale.record}: ${index + 1} · {team} · {date}`),
        paragraph(template.summary),
        `<h2>${escapeXml(template.heading)}</h2>`,
        `<${listTag}>${template.items.map((item) => `<li>${paragraph(item)}</li>`).join('')}</${listTag}>`,
        paragraph(template.closing),
      ].join(''),
    };
  });
}

function escapeXml(text: string): string {
  return text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}
