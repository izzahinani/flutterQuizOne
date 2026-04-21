/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useRef, useEffect } from 'react';
import { 
  FileText, 
  Upload, 
  Send, 
  Download, 
  Camera, 
  CheckCircle2, 
  AlertCircle,
  Loader2,
  ChevronRight,
  ClipboardList
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { GoogleGenAI, Type } from "@google/genai";
import * as pdfjs from 'pdfjs-dist';
import html2canvas from 'html2canvas';
import { jsPDF } from 'jspdf';

// Initialize PDF.js worker
pdfjs.GlobalWorkerOptions.workerSrc = `//unpkg.com/pdfjs-dist@${pdfjs.version}/build/pdf.worker.min.mjs`;

/// --- Rubric Configuration ---
const RUBRIC = [
  {
    id: "q1",
    label: "Q1",
    question: "Flutter Definition & Purpose",
    criteria: "Understanding of Flutter concept",
    levels: [
      { score: 4, label: "Excellent", text: "Clearly defines Flutter, mentions open-source, Google, Dart, and multi-platform purpose" },
      { score: 3, label: "Good", text: "Defines Flutter with at least two key features" },
      { score: 2, label: "Satisfactory", text: "Basic definition with limited purpose" },
      { score: 1, label: "Weak", text: "Incorrect or vague definition" },
      { score: 0, label: "Fail", text: "No answer given" }
    ]
  },
  {
    id: "q2",
    label: "Q2",
    question: "Widget-Based Architecture",
    criteria: "Understanding of widgets",
    levels: [
      { score: 4, label: "Excellent", text: "Explains widgets clearly, includes 'everything is a widget' and its importance in UI" },
      { score: 3, label: "Good", text: "Explains widgets but lacks depth/examples" },
      { score: 2, label: "Satisfactory", text: "Mentions widgets with limited understanding" },
      { score: 1, label: "Weak", text: "Incorrect or missing explanation" },
      { score: 0, label: "Fail", text: "No answer given" }
    ]
  },
  {
    id: "q3",
    label: "Q3",
    question: "Single Codebase Advantage",
    criteria: "Understanding of cross-platform benefits",
    levels: [
      { score: 4, label: "Excellent", text: "Explains efficiency, reduced time, and consistency across platforms" },
      { score: 3, label: "Good", text: "Mentions advantage but lacks detail" },
      { score: 2, label: "Satisfactory", text: "Partial understanding" },
      { score: 1, label: "Weak", text: "Incorrect or irrelevant answer" },
      { score: 0, label: "Fail", text: "No answer given" }
    ]
  },
  {
    id: "q4",
    label: "Q4",
    question: "Hot Reload Feature",
    criteria: "Understanding of hot reload",
    levels: [
      { score: 4, label: "Excellent", text: "Clearly explains hot reload and its benefits in speed and debugging" },
      { score: 3, label: "Good", text: "Defines hot reload with limited benefits" },
      { score: 2, label: "Satisfactory", text: "Mentions hot reload unclearly" },
      { score: 1, label: "Weak", text: "Incorrect or no understanding" },
      { score: 0, label: "Fail", text: "No answer given" }
    ]
  },
  {
    id: "q5",
    label: "Q5",
    question: "Community & Ecosystem",
    criteria: "Understanding of support system",
    levels: [
      { score: 4, label: "Excellent", text: "Explains role of community, documentation, and plugins clearly" },
      { score: 3, label: "Good", text: "Mentions at least two elements" },
      { score: 2, label: "Satisfactory", text: "Mentions one element with limited explanation" },
      { score: 1, label: "Weak", text: "Incorrect or irrelevant response" },
      { score: 0, label: "Fail", text: "No answer given" }
    ]
  }
];

interface FeedbackResult {
  scores: Record<string, number>;
  feedback: Record<string, string>;
  summary: string;
  totalScore: number;
}

export default function App() {
  const [inputText, setInputText] = useState('');
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [result, setResult] = useState<FeedbackResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const reportRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY! });

  const extractTextFromPDF = async (file: File): Promise<string> => {
    const arrayBuffer = await file.arrayBuffer();
    const pdf = await pdfjs.getDocument({ data: arrayBuffer }).promise;
    let text = '';
    for (let i = 1; i <= pdf.numPages; i++) {
      const page = await pdf.getPage(i);
      const content = await page.getTextContent();
      const pageText = content.items.map((item: any) => item.str).join(' ');
      text += pageText + '\n';
    }
    return text;
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (file.type !== 'application/pdf') {
      setError('Please upload a PDF file.');
      return;
    }

    try {
      setIsAnalyzing(true);
      setError(null);
      const text = await extractTextFromPDF(file);
      setInputText(text);
    } catch (err: any) {
      setError('Failed to read PDF file. ' + err.message);
    } finally {
      setIsAnalyzing(false);
    }
  };

  const analyzeFeedback = async () => {
    if (!inputText.trim()) {
      setError('Please provide a student answer.');
      return;
    }

    setIsAnalyzing(true);
    setError(null);

    try {
      const response = await ai.models.generateContent({
        model: "gemini-3-flash-preview",
        config: {
          systemInstruction: `You are an expert Flutter instructor using a specific rubric to grade student answers for "FlutterQuizOne".
          Grade the student's answer based on these 5 questions:
          1. Q1: Flutter Definition & Purpose
          2. Q2: Widget-Based Architecture
          3. Q3: Single Codebase Advantage
          4. Q4: Hot Reload Feature
          5. Q5: Community & Ecosystem
          
          For each question, assign a score of 0-4 based on the rubric provided. 
          Also provide a brief, supportive feedback sentence for each question in simple language.
          Finally, provide a very short overall summary.
          
          Rubric Details:
          Q1: 4=Excellent (Google, Dart, Open source, Multi-platform), 3=Good (2+ features), 2=Satisfactory (Basic), 1=Weak, 0=Fail (No answer).
          Q2: 4=Excellent (Clearly explains architecture + 'everything is a widget'), 3=Good (Lacks depth), 2=Satisfactory (Limited), 1=Weak, 0=Fail (No answer).
          Q3: 4=Excellent (Efficiency, reduced time, consistency), 3=Good (Lacks detail), 2=Satisfactory (Partial), 1=Weak, 0=Fail (No answer).
          Q4: 4=Excellent (Speed + Debugging benefits), 3=Good (Limited benefits), 2=Satisfactory (Unclear), 1=Weak, 0=Fail (No answer).
          Q5: 4=Excellent (Community, Docs, Plugins), 3=Good (2 elements), 2=Satisfactory (1 element), 1=Weak, 0=Fail (No answer).`,
          responseMimeType: "application/json",
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              scores: {
                type: Type.OBJECT,
                properties: {
                  q1: { type: Type.NUMBER },
                  q2: { type: Type.NUMBER },
                  q3: { type: Type.NUMBER },
                  q4: { type: Type.NUMBER },
                  q5: { type: Type.NUMBER },
                }
              },
              feedback: {
                type: Type.OBJECT,
                properties: {
                  q1: { type: Type.STRING },
                  q2: { type: Type.STRING },
                  q3: { type: Type.STRING },
                  q4: { type: Type.STRING },
                  q5: { type: Type.STRING },
                }
              },
              summary: { type: Type.STRING }
            }
          }
        },
        contents: `Student Answer: ${inputText}`
      });

      const data = JSON.parse(response.text);
      const totalScore = Object.values(data.scores as Record<string, number>).reduce((a, b) => a + b, 0);
      
      setResult({ ...data, totalScore });
    } catch (err: any) {
      setError('Analysis failed: ' + err.message);
    } finally {
      setIsAnalyzing(false);
    }
  };

  const captureReport = async () => {
    if (!reportRef.current) return;
    try {
      setIsAnalyzing(true);
      setError(null);
      const canvas = await html2canvas(reportRef.current, {
        scale: 2,
        useCORS: true,
        backgroundColor: '#ffffff',
        logging: false
      });
      const dataUrl = canvas.toDataURL('image/png');
      const link = document.createElement('a');
      link.download = `Snapshot_${new Date().getTime()}.png`;
      link.href = dataUrl;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
    } catch (err: any) {
      setError('Snapshot failed: ' + err.message);
    } finally {
      setIsAnalyzing(false);
    }
  };

  const downloadPDF = async () => {
    if (!reportRef.current) return;
    try {
      setIsAnalyzing(true);
      setError(null);
      
      // Capture with standard options
      const canvas = await html2canvas(reportRef.current, {
        scale: 2,
        useCORS: true,
        backgroundColor: '#ffffff',
        logging: false
      });
      
      const imgData = canvas.toDataURL('image/png');
      const pdf = new jsPDF('p', 'mm', 'a4');
      
      const pageWidth = pdf.internal.pageSize.getWidth();
      const pageHeight = pdf.internal.pageSize.getHeight();
      
      const imgProps = pdf.getImageProperties(imgData);
      const imgWidth = pageWidth;
      const imgHeight = (imgProps.height * imgWidth) / imgProps.width;
      
      let heightLeft = imgHeight;
      let position = 0;

      // Add first page
      pdf.addImage(imgData, 'PNG', 0, position, imgWidth, imgHeight, undefined, 'FAST');
      heightLeft -= pageHeight;

      // Add subsequent pages if the content is longer than one page
      while (heightLeft > 0) {
        position = heightLeft - imgHeight;
        pdf.addPage();
        pdf.addImage(imgData, 'PNG', 0, position, imgWidth, imgHeight, undefined, 'FAST');
        heightLeft -= pageHeight;
      }

      const timestamp = new Date().getTime();
      const pdfBlob = pdf.output('blob');
      const blobUrl = URL.createObjectURL(pdfBlob);
      const link = document.createElement('a');
      link.href = blobUrl;
      link.download = `Feedback_Report_${timestamp}.pdf`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      setTimeout(() => URL.revokeObjectURL(blobUrl), 100);
      
    } catch (err: any) {
      console.error('PDF generation error:', err);
      setError('PDF export failed. Please try "Snapshot" instead or refresh.');
    } finally {
      setIsAnalyzing(false);
    }
  };

  return (
    <div className="flex h-screen bg-[#f8fafc] text-slate-900 font-sans overflow-hidden">
      {/* Sidebar */}
      <aside className="w-80 bg-white border-r border-slate-200 flex flex-col p-6 overflow-y-auto">
        <div className="flex items-center gap-2 mb-8">
          <div className="w-8 h-8 bg-blue-600 rounded-lg flex items-center justify-center text-white font-bold">F</div>
          <h1 className="text-xl font-bold text-slate-800 tracking-tight">FlutterQuizOne</h1>
        </div>

        <div className="flex-1 space-y-6">
          <div className="space-y-2">
            <label className="text-xs font-semibold uppercase text-slate-500 tracking-wider">Student Submission</label>
            <textarea
              value={inputText}
              onChange={(e) => setInputText(e.target.value)}
              className="w-full h-48 p-3 text-sm bg-slate-50 border border-slate-200 rounded-lg focus:ring-2 focus:ring-blue-500 focus:outline-none resize-none"
              placeholder="Paste student quiz answer here..."
            />
          </div>

          <div className="space-y-2">
            <label className="text-xs font-semibold uppercase text-slate-500 tracking-wider">PDF Upload</label>
            <div 
              onClick={() => fileInputRef.current?.click()}
              className="border-2 border-dashed border-slate-200 rounded-lg p-6 text-center cursor-pointer hover:bg-slate-50 transition-colors group"
            >
              <Upload className="w-6 h-6 mx-auto mb-2 text-slate-400 group-hover:text-blue-500 transition-colors" />
              <span className="text-xs text-slate-500 font-medium">Click to upload PDF</span>
              <input 
                type="file" 
                ref={fileInputRef} 
                className="hidden" 
                accept="application/pdf"
                onChange={handleFileUpload}
              />
            </div>
          </div>

          <button
            onClick={analyzeFeedback}
            disabled={isAnalyzing || !inputText.trim()}
            className="w-full py-3 bg-blue-600 text-white rounded-lg font-semibold text-sm hover:bg-blue-700 transition-colors shadow-lg shadow-blue-200 disabled:bg-slate-200 disabled:shadow-none flex items-center justify-center gap-2"
          >
            {isAnalyzing ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <Send className="w-4 h-4" />
            )}
            {isAnalyzing ? 'Analyzing...' : 'Generate Feedback'}
          </button>

          <AnimatePresence>
            {error && (
              <motion.div 
                initial={{ opacity: 0, y: -10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -10 }}
                className="flex items-center gap-2 p-3 bg-red-50 text-red-600 text-[10px] uppercase font-bold rounded-lg border border-red-100"
              >
                <AlertCircle className="w-3 h-3 shrink-0" />
                {error}
              </motion.div>
            )}
          </AnimatePresence>
        </div>

        <div className="pt-6 border-t border-slate-100 mt-6">
          <div className="p-3 bg-blue-50 rounded-lg">
            <p className="text-[10px] text-blue-700 leading-relaxed uppercase font-bold">Tip:</p>
            <p className="text-[10px] text-blue-600 leading-relaxed font-medium">Evaluate the role of Flutter’s 
            community support and ecosystem for accurate grading.</p>
          </div>
        </div>
      </aside>

      {/* Main Content Area */}
      <main className="flex-1 flex flex-col overflow-y-auto p-8 bg-slate-50">
        <header className="flex justify-between items-center mb-6">
          <div>
            <h2 className="text-2xl font-bold text-slate-900 tracking-tight">Feedback Report</h2>
            <p className="text-sm text-slate-500 mt-1">
              Assessment results based on the standard Flutter Introduction rubric.
            </p>
          </div>
          <div className="flex gap-3">
            <button 
              onClick={captureReport}
              className="flex items-center gap-2 px-4 py-2 bg-white border border-slate-200 rounded-lg text-sm font-medium hover:bg-slate-50 transition-all"
            >
              <Camera className="w-4 h-4" />
              Snapshot
            </button>
            <button 
              onClick={downloadPDF}
              className="flex items-center gap-2 px-4 py-2 bg-slate-900 text-white rounded-lg text-sm font-medium hover:bg-slate-800 transition-colors shadow-md"
            >
              <Download className="w-4 h-4" />
              Export PDF
            </button>
          </div>
        </header>

        <AnimatePresence mode="wait">
          {isAnalyzing ? (
            <motion.div 
              key="loading"
              className="flex-1 flex flex-col items-center justify-center space-y-4 bg-white rounded-xl shadow-sm border border-slate-200 p-12"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
            >
              <Loader2 className="w-8 h-8 text-blue-600 animate-spin" />
              <div className="text-center">
                <p className="text-sm font-semibold text-slate-800">Analyzing Response...</p>
                <p className="text-xs text-slate-400">Comparing student answers to requirements</p>
              </div>
            </motion.div>
          ) : result ? (
            <motion.div 
              key="result"
              className="grid grid-cols-12 gap-6"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
            >
              {/* Report Body */}
              <div ref={reportRef} className="col-span-12 xl:col-span-12 grid grid-cols-12 gap-6 p-1 print:p-0">
                <div className="col-span-12 md:col-span-8">
                  <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
                    <table className="w-full text-left border-collapse">
                      <thead className="bg-[#f8fafc]">
                        <tr className="text-[9px] font-bold uppercase text-slate-500 tracking-widest">
                          <th className="p-4 border-b border-slate-200 w-24">Item</th>
                          <th className="p-4 border-b border-slate-200 w-40 border-x">Criteria</th>
                          <th className="p-4 border-b border-slate-200">Rubric Marking (4 - 0)</th>
                        </tr>
                      </thead>
                      <tbody className="text-slate-700 font-sans">
                        {RUBRIC.map((item) => {
                          const achievedScore = result.scores[item.id.toLowerCase()];
                          return (
                            <tr key={item.id} className="border-b border-slate-100 last:border-none">
                              <td className="p-3 align-top bg-[#f8fafc] text-center border-r">
                                <div className="text-[10px] font-black text-slate-800 uppercase tracking-tighter">{item.label}</div>
                                <div className="text-[8px] text-slate-400 font-bold uppercase leading-tight">{item.question}</div>
                              </td>
                              <td className="p-3 align-top bg-white border-r">
                                <div className="text-[9px] font-bold text-slate-600 leading-tight uppercase">
                                  {item.criteria}
                                </div>
                              </td>
                              <td className="p-0">
                                <div className="grid grid-cols-5 h-full min-h-[80px]">
                                  {item.levels.map((level) => {
                                    const isAchieved = level.score === achievedScore;
                                    return (
                                      <div 
                                        key={level.score}
                                        className={`rubric-cell ${isAchieved ? 'achieved' : ''}`}
                                      >
                                        <div className="flex flex-col h-full border-r border-slate-50 last:border-none">
                                          <span className={`text-[9px] font-bold uppercase mb-1 ${isAchieved ? 'text-green-700' : 'text-slate-400'}`}>
                                            {level.label}
                                          </span>
                                          <p className={`text-[10px] leading-snug ${isAchieved ? 'text-green-800 font-medium' : 'text-slate-500'}`}>
                                            {level.text}
                                          </p>
                                        </div>
                                      </div>
                                    );
                                  })}
                                </div>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </div>

                <div className="col-span-12 md:col-span-4 space-y-6">
                  {/* Score Card */}
                  <div className="bg-white rounded-xl border border-slate-200 shadow-sm p-6 text-center">
                    <div className="text-[10px] text-slate-500 uppercase tracking-widest font-bold">Total Score</div>
                    <div className="text-7xl font-black text-blue-600 my-4 italic tracking-tighter">
                      {result.totalScore}
                      <span className="text-2xl text-slate-200 not-italic ml-1">/20</span>
                    </div>
                    <div className={`inline-block px-3 py-1 rounded-full text-[10px] font-bold uppercase ${
                      result.totalScore >= 16 ? 'bg-green-100 text-green-700' : 
                      result.totalScore >= 10 ? 'bg-blue-100 text-blue-700' : 
                      'bg-orange-100 text-orange-700'
                    }`}>
                      Achievement Level: {result.totalScore >= 16 ? 'High' : result.totalScore >= 10 ? 'Medium' : 'Low'}
                    </div>
                  </div>

                  {/* Summary Card */}
                  <div className="bg-white rounded-xl border border-slate-200 shadow-sm p-6">
                    <h3 className="font-bold text-slate-800 mb-4 text-[10px] uppercase tracking-widest border-b border-slate-100 pb-2">Teacher Feedback</h3>
                    <ul className="space-y-4">
                      {Object.keys(result.feedback).map((key) => (
                        <li key={key} className="flex gap-3">
                          <span className="text-blue-500 text-xs text-[10px]">●</span>
                          <p className="text-[11px] text-slate-600 leading-relaxed font-medium italic">
                            {result.feedback[key]}
                          </p>
                        </li>
                      ))}
                      <li className="flex gap-3 pt-4 border-t border-slate-50">
                        <span className="text-green-500 text-xs">●</span>
                        <p className="text-[11px] text-slate-800 leading-relaxed font-bold">
                          Summary: {result.summary}
                        </p>
                      </li>
                    </ul>
                  </div>
                </div>
              </div>
            </motion.div>
          ) : (
            <motion.div 
              key="empty"
              className="flex-1 flex flex-col items-center justify-center border-2 border-dashed border-slate-200 rounded-2xl bg-white/50 p-12 text-center"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
            >
              <FileText className="w-12 h-12 text-slate-200 mb-4" />
              <h3 className="text-lg font-bold text-slate-800">Ready for Analysis</h3>
              <p className="text-sm text-slate-500 max-w-sm mt-1">
                Upload or paste student answers in the sidebar to generate a minimalist feedback report.
              </p>
            </motion.div>
          )}
        </AnimatePresence>
      </main>
    </div>
  );
}
