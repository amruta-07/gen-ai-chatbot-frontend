import React, { useState, useRef } from 'react';
import axios from 'axios';
import './App.css';

const API_BASE = 'http://localhost:8000';

function App() {
  const [file, setFile] = useState(null);
  const [uploadStatus, setUploadStatus] = useState('');
  const [question, setQuestion] = useState('');
  const [conversation, setConversation] = useState([]);
  const [isLoading, setIsLoading] = useState(false);
  const [isRecording, setIsRecording] = useState(false);
  const [isPlaying, setIsPlaying] = useState(false);

  const mediaRecorderRef = useRef(null);
  const audioChunksRef = useRef([]);
  const fileInputRef = useRef(null);

  const handleFileUpload = async (event) => {
    const selectedFile = event.target.files[0];
    if (!selectedFile) return;

    if (selectedFile.type !== 'application/pdf') {
      alert('Please upload a PDF file');
      return;
    }

    if (selectedFile.size > 10 * 1024 * 1024) {
      alert('File size must be less than 10MB');
      return;
    }

    setFile(selectedFile);
    setUploadStatus('Uploading...');

    const formData = new FormData();
    formData.append('file', selectedFile);

    try {
      const response = await axios.post(`${API_BASE}/upload-pdf`, formData, {
        headers: {
          'Content-Type': 'multipart/form-data',
        },
      });

      setUploadStatus(`Uploaded successfully! Pages: ${response.data.pages}`);
      setConversation([]);
    } catch (error) {
      console.error('Upload error:', error);
      setUploadStatus('Upload failed. Please try again.');
    }
  };

  const handleAskQuestion = async () => {
    if (!question.trim()) return;
    if (!file) {
      alert('Please upload a PDF first');
      return;
    }

    setIsLoading(true);
    const currentQuestion = question;

    // Add user question to conversation
    setConversation(prev => [...prev, { type: 'user', content: currentQuestion }]);
    setQuestion('');

    try {
      const response = await axios.post(`${API_BASE}/ask-question`, {
        question: currentQuestion,
        context: '' // Context is handled on backend
      });

      const answer = response.data.answer;

      // Add AI response to conversation
      setConversation(prev => [...prev, { type: 'assistant', content: answer }]);
    } catch (error) {
      console.error('Error asking question:', error);
      setConversation(prev => [...prev, {
        type: 'assistant',
        content: 'Sorry, I encountered an error processing your question.'
      }]);
    } finally {
      setIsLoading(false);
    }
  };

  const startRecording = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mediaRecorder = new MediaRecorder(stream);
      mediaRecorderRef.current = mediaRecorder;
      audioChunksRef.current = [];

      mediaRecorder.ondataavailable = (event) => {
        audioChunksRef.current.push(event.data);
      };

      mediaRecorder.onstop = async () => {
        const audioBlob = new Blob(audioChunksRef.current, { type: 'audio/wav' });
        await processAudioRecording(audioBlob);
        stream.getTracks().forEach(track => track.stop());
      };

      mediaRecorder.start();
      setIsRecording(true);
    } catch (error) {
      console.error('Error starting recording:', error);
      alert('Error accessing microphone. Please check permissions.');
    }
  };

  const stopRecording = () => {
    if (mediaRecorderRef.current && isRecording) {
      mediaRecorderRef.current.stop();
      setIsRecording(false);
    }
  };

  const processAudioRecording = async (audioBlob) => {
    try {
      // Convert blob to base64
      const reader = new FileReader();
      reader.readAsDataURL(audioBlob);

      reader.onloadend = async () => {
        const base64Audio = reader.result.split(',')[1];

        // Send to backend for speech-to-text
        const response = await axios.post(`${API_BASE}/speech-to-text`, {
          audio_data: base64Audio
        });

        const questionText = response.data.text;
        setQuestion(questionText);
      };
    } catch (error) {
      console.error('Error processing audio:', error);
    }
  };

  const speakAnswer = async (text) => {
    if (isPlaying) return;

    try {
      setIsPlaying(true);

      const response = await axios.post(`${API_BASE}/text-to-speech`, {
        text: text
      });

      const audioData = response.data.audio_data;
      const audioBlob = new Blob(
        [Uint8Array.from(atob(audioData), c => c.charCodeAt(0))],
        { type: 'audio/wav' }
      );

      const audioUrl = URL.createObjectURL(audioBlob);
      const audio = new Audio(audioUrl);

      audio.onended = () => {
        setIsPlaying(false);
        URL.revokeObjectURL(audioUrl);
      };

      audio.play();
    } catch (error) {
      console.error('Error with text-to-speech:', error);
      setIsPlaying(false);
    }
  };

  const triggerFileInput = () => {
    fileInputRef.current?.click();
  };

  return (
    <div className="app">
      <div className="container">
        <header className="header">
          <h1 className="logo">PDF Q&A Assistant</h1>
        </header>

        <div className="upload-section">
          <input
            type="file"
            ref={fileInputRef}
            onChange={handleFileUpload}
            accept=".pdf"
            style={{ display: 'none' }}
          />
          <button
            className="upload-btn"
            onClick={triggerFileInput}
          >
            Upload PDF
          </button>
          {file && (
            <div className="file-info">
              <span>PDF: {file.name}</span>
              <span className="upload-status">{uploadStatus}</span>
            </div>
          )}
        </div>

        <div className="chat-container">
          <div className="conversation">
            {conversation.map((msg, index) => (
              <div key={index} className={`message ${msg.type}`}>
                <div className="message-content">
                  {msg.content}
                </div>
                {msg.type === 'assistant' && (
                  <button
                    className="speak-btn"
                    onClick={() => speakAnswer(msg.content)}
                    disabled={isPlaying}
                  >
                    {isPlaying ? 'Speaking...' : '🔊'}
                  </button>
                )}
              </div>
            ))}
            {isLoading && (
              <div className="message assistant">
                <div className="loading">Thinking...</div>
              </div>
            )}
          </div>

          <div className="input-section">
            <div className="voice-controls">
              <button
                className={`voice-btn ${isRecording ? 'recording' : ''}`}
                onMouseDown={startRecording}
                onMouseUp={stopRecording}
                onTouchStart={startRecording}
                onTouchEnd={stopRecording}
              >
                {isRecording ? '🎤 Recording...' : '🎤 Hold to Speak'}
              </button>
            </div>

            <div className="text-input-container">
              <input
                type="text"
                value={question}
                onChange={(e) => setQuestion(e.target.value)}
                placeholder="Ask a question..."
                className="question-input"
                onKeyPress={(e) => e.key === 'Enter' && handleAskQuestion()}
              />
              <button
                onClick={handleAskQuestion}
                disabled={isLoading || !question.trim()}
                className="send-btn"
              >
                Send
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

export default App;