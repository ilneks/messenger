import React, { useState, useEffect, useRef } from 'react';
import axios from 'axios';
import './Chat.css';

const API_URL = 'http://192.168.1.149:5000';

function Chat({ socket, currentUser }) {
  const [contacts, setContacts] = useState([]);
  const [allUsers, setAllUsers] = useState([]);
  const [selectedUser, setSelectedUser] = useState(null);
  const [messages, setMessages] = useState([]);
  const [newMessage, setNewMessage] = useState('');
  const [onlineUsers, setOnlineUsers] = useState([]);
  const [showAddContact, setShowAddContact] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState([]);
  const [editingMessage, setEditingMessage] = useState(null);
  const [editContent, setEditContent] = useState('');
  const [incomingCall, setIncomingCall] = useState(null);
  const [isCalling, setIsCalling] = useState(false);
  const fileInputRef = useRef(null);
  const messagesEndRef = useRef(null);
  const localVideoRef = useRef(null);
  const remoteVideoRef = useRef(null);
  const peerConnectionRef = useRef(null);

  useEffect(() => {
    socket.emit('user-online', currentUser.id);
    
    fetchContacts();
    
    socket.on('users-online', (onlineUserIds) => {
      setOnlineUsers(onlineUserIds);
    });
    
    socket.on('receive-message', (message) => {
      setMessages(prev => [...prev, message]);
    });

    socket.on('message-edited', (data) => {
      setMessages(prev => prev.map(msg => 
        msg._id === data.messageId ? { ...msg, content: data.content, edited: true } : msg
      ));
    });

    socket.on('message-deleted', (data) => {
      setMessages(prev => prev.map(msg => 
        msg._id === data.messageId ? { ...msg, deleted: true, content: 'Message deleted' } : msg
      ));
    });

    socket.on('incoming-call', (data) => {
      setIncomingCall(data);
    });

    socket.on('call-answered', (signal) => {
      if (peerConnectionRef.current) {
        peerConnectionRef.current.setRemoteDescription(new RTCSessionDescription(signal));
      }
    });

    socket.on('call-rejected', () => {
      setIsCalling(false);
      alert('Вызов отклонен');
    });

    socket.on('call-ended', () => {
      setIsCalling(false);
      if (peerConnectionRef.current) {
        peerConnectionRef.current.close();
      }
      if (localVideoRef.current) {
        localVideoRef.current.srcObject = null;
      }
      if (remoteVideoRef.current) {
        remoteVideoRef.current.srcObject = null;
      }
    });
    
    return () => {
      socket.off('users-online');
      socket.off('receive-message');
      socket.off('message-edited');
      socket.off('message-deleted');
      socket.off('incoming-call');
      socket.off('call-answered');
      socket.off('call-rejected');
      socket.off('call-ended');
    };
  }, [socket, currentUser.id]);

  useEffect(() => {
    scrollToBottom();
  }, [messages]);

  const fetchContacts = async () => {
    try {
      const token = localStorage.getItem('token');
      const response = await axios.get(`${API_URL}/api/users/contacts`, {
        headers: { Authorization: `Bearer ${token}` }
      });
      setContacts(response.data);
    } catch (error) {
      console.error('Failed to fetch contacts:', error);
    }
  };

  const searchUsers = async () => {
    if (!searchQuery.trim()) return;
    
    try {
      const token = localStorage.getItem('token');
      const response = await axios.get(`${API_URL}/api/users/search/${searchQuery}`, {
        headers: { Authorization: `Bearer ${token}` }
      });
      setSearchResults(response.data);
    } catch (error) {
      console.error('Failed to search users:', error);
    }
  };

  const addContact = async (userId) => {
    try {
      const token = localStorage.getItem('token');
      await axios.post(`${API_URL}/api/users/add-contact/${userId}`, {}, {
        headers: { Authorization: `Bearer ${token}` }
      });
      fetchContacts();
      setShowAddContact(false);
      setSearchQuery('');
      setSearchResults([]);
    } catch (error) {
      console.error('Failed to add contact:', error);
    }
  };

  const selectUser = async (user) => {
    setSelectedUser(user);
    setMessages([]);
    
    try {
      const token = localStorage.getItem('token');
      const response = await axios.get(`${API_URL}/api/messages/${user._id}`, {
        headers: { Authorization: `Bearer ${token}` }
      });
      setMessages(response.data);
    } catch (error) {
      console.error('Failed to fetch messages:', error);
    }
  };

  const sendMessage = (e) => {
    e.preventDefault();
    if (!newMessage.trim() || !selectedUser) return;

    const messageData = {
      senderId: currentUser.id,
      receiverId: selectedUser._id,
      content: newMessage,
      timestamp: new Date()
    };

    socket.emit('send-message', messageData);
    
    // Сохраняем в БД
    const token = localStorage.getItem('token');
    axios.post(`${API_URL}/api/messages`, {
      receiverId: selectedUser._id,
      content: newMessage,
      messageType: 'text'
    }, {
      headers: { Authorization: `Bearer ${token}` }
    }).then(response => {
      setMessages(prev => [...prev, response.data]);
    }).catch(error => {
      console.error('Failed to save message:', error);
    });

    setNewMessage('');
  };

  const sendImage = async (e) => {
    const file = e.target.files[0];
    if (!file || !selectedUser) return;

    const formData = new FormData();
    formData.append('image', file);
    formData.append('receiverId', selectedUser._id);

    try {
      const token = localStorage.getItem('token');
      const response = await axios.post(`${API_URL}/api/messages/upload-image`, formData, {
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'multipart/form-data'
        }
      });
      
      setMessages(prev => [...prev, response.data]);
      socket.emit('send-message', response.data);
    } catch (error) {
      console.error('Failed to send image:', error);
    }
  };

  const editMessage = async (messageId) => {
    if (!editContent.trim()) return;

    try {
      const token = localStorage.getItem('token');
      const response = await axios.put(`${API_URL}/api/messages/edit/${messageId}`, {
        content: editContent
      }, {
        headers: { Authorization: `Bearer ${token}` }
      });

      setMessages(prev => prev.map(msg => 
        msg._id === messageId ? { ...msg, content: editContent, edited: true } : msg
      ));

      socket.emit('edit-message', {
        messageId,
        content: editContent,
        receiverId: selectedUser._id
      });

      setEditingMessage(null);
      setEditContent('');
    } catch (error) {
      console.error('Failed to edit message:', error);
    }
  };

  const deleteMessage = async (messageId) => {
    if (!window.confirm('Удалить сообщение?')) return;

    try {
      const token = localStorage.getItem('token');
      await axios.delete(`${API_URL}/api/messages/${messageId}`, {
        headers: { Authorization: `Bearer ${token}` }
      });

      setMessages(prev => prev.map(msg => 
        msg._id === messageId ? { ...msg, deleted: true, content: 'Message deleted' } : msg
      ));

      socket.emit('delete-message', {
        messageId,
        receiverId: selectedUser._id
      });
    } catch (error) {
      console.error('Failed to delete message:', error);
    }
  };

  const startCall = async () => {
    if (!selectedUser) return;

    try {
      const localStream = await navigator.mediaDevices.getUserMedia({ 
        video: true, 
        audio: true 
      });
      
      localVideoRef.current.srcObject = localStream;
      
      const peerConnection = new RTCPeerConnection();
      peerConnectionRef.current = peerConnection;
      
      localStream.getTracks().forEach(track => {
        peerConnection.addTrack(track, localStream);
      });

      peerConnection.ontrack = (event) => {
        remoteVideoRef.current.srcObject = event.streams[0];
      };

      const offer = await peerConnection.createOffer();
      await peerConnection.setLocalDescription(offer);

      socket.emit('call-user', {
        receiverId: selectedUser._id,
        senderId: currentUser.id,
        signal: offer,
        callerName: currentUser.username
      });

      setIsCalling(true);
    } catch (error) {
      console.error('Failed to start call:', error);
      alert('Не удалось начать звонок');
    }
  };

  const answerCall = async () => {
    try {
      const localStream = await navigator.mediaDevices.getUserMedia({ 
        video: true, 
        audio: true 
      });
      
      localVideoRef.current.srcObject = localStream;
      
      const peerConnection = new RTCPeerConnection();
      peerConnectionRef.current = peerConnection;
      
      localStream.getTracks().forEach(track => {
        peerConnection.addTrack(track, localStream);
      });

      peerConnection.ontrack = (event) => {
        remoteVideoRef.current.srcObject = event.streams[0];
      };

      await peerConnection.setRemoteDescription(new RTCSessionDescription(incomingCall.signal));
      const answer = await peerConnection.createAnswer();
      await peerConnection.setLocalDescription(answer);

      socket.emit('answer-call', {
        receiverId: incomingCall.from,
        signal: answer
      });

      setIncomingCall(null);
      setIsCalling(true);
    } catch (error) {
      console.error('Failed to answer call:', error);
    }
  };

  const endCall = () => {
    socket.emit('end-call', {
      receiverId: selectedUser._id
    });
    
    if (peerConnectionRef.current) {
      peerConnectionRef.current.close();
    }
    
    if (localVideoRef.current) {
      localVideoRef.current.srcObject = null;
    }
    
    if (remoteVideoRef.current) {
      remoteVideoRef.current.srcObject = null;
    }
    
    setIsCalling(false);
  };

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  };

  return (
    <div className="chat-container">
      <div className="sidebar">
        <div className="current-user">
          <h3>{currentUser.username}</h3>
          <button className="add-contact-btn" onClick={() => setShowAddContact(true)}>
            + Добавить
          </button>
        </div>
        
        {showAddContact && (
          <div className="add-contact-modal">
            <div className="add-contact-content">
              <h4>Добавить контакт</h4>
              <div className="search-box">
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Поиск по нику..."
                />
                <button onClick={searchUsers}>Найти</button>
              </div>
              <div className="search-results">
                {searchResults.map(user => (
                  <div key={user._id} className="search-result-item">
                    <span>{user.username}</span>
                    <button onClick={() => addContact(user._id)}>Добавить</button>
                  </div>
                ))}
              </div>
              <button className="close-modal" onClick={() => setShowAddContact(false)}>Закрыть</button>
            </div>
          </div>
        )}
        
        <div className="contacts-list">
          {contacts.map(contact => (
            <div
              key={contact._id}
              onClick={() => selectUser(contact.user)}
              className={`user-item ${selectedUser?._id === contact.user._id ? 'active' : ''}`}
            >
              <span>{contact.user.username}</span>
              <span className={`status-dot ${onlineUsers.includes(contact.user._id) ? 'online' : 'offline'}`} />
            </div>
          ))}
        </div>
      </div>
      
      <div className="chat-area">
        {selectedUser ? (
          <>
            <div className="chat-header">
              <h3>{selectedUser.username}</h3>
              <button className="call-btn" onClick={startCall}>
                📞 Звонок
              </button>
            </div>
            
            <div className="messages-container">
              {messages.map((message, index) => (
                <div
                  key={message._id || index}
                  className={`message ${message.senderId === currentUser.id || message.sender === currentUser.id ? 'sent' : 'received'}`}
                >
                  {message.messageType === 'image' ? (
                    <img 
                      src={`${API_URL}${message.fileUrl}`} 
                      alt="Image" 
                      className="message-image"
                    />
                  ) : (
                    <div className="message-content">
                      {message.content}
                      {message.edited && <span className="edited-mark"> (изм.)</span>}
                    </div>
                  )}
                  
                  {(message.senderId === currentUser.id || message.sender === currentUser.id) && !message.deleted && (
                    <div className="message-actions">
                      <button onClick={() => {
                        setEditingMessage(message._id);
                        setEditContent(message.content);
                      }}>
                        ✏️
                      </button>
                      <button onClick={() => deleteMessage(message._id)}>
                        🗑️
                      </button>
                    </div>
                  )}
                </div>
              ))}
              
              {editingMessage && (
                <div className="edit-modal">
                  <input
                    type="text"
                    value={editContent}
                    onChange={(e) => setEditContent(e.target.value)}
                  />
                  <button onClick={() => editMessage(editingMessage)}>Сохранить</button>
                  <button onClick={() => setEditingMessage(null)}>Отмена</button>
                </div>
              )}
              
              <div ref={messagesEndRef} />
            </div>
            
            <form className="message-input" onSubmit={sendMessage}>
              <input
                type="file"
                ref={fileInputRef}
                onChange={sendImage}
                accept="image/*"
                style={{ display: 'none' }}
              />
              <button 
                type="button" 
                className="attach-btn"
                onClick={() => fileInputRef.current.click()}
              >
                📎
              </button>
              <input
                type="text"
                value={newMessage}
                onChange={(e) => setNewMessage(e.target.value)}
                placeholder="Сообщение..."
              />
              <button type="submit" className="send-btn">➤</button>
            </form>
          </>
        ) : (
          <div className="no-chat-selected">
            <h2>Выберите контакт для общения</h2>
          </div>
        )}
      </div>

      {incomingCall && (
        <div className="incoming-call-modal">
          <div className="call-modal-content">
            <h3>Входящий звонок</h3>
            <p>От: {incomingCall.callerName}</p>
            <button onClick={answerCall}>Принять</button>
            <button onClick={() => {
              socket.emit('reject-call', { receiverId: incomingCall.from });
              setIncomingCall(null);
            }}>Отклонить</button>
          </div>
        </div>
      )}

      {isCalling && (
        <div className="call-container">
          <video ref={localVideoRef} autoPlay muted className="local-video" />
          <video ref={remoteVideoRef} autoPlay className="remote-video" />
          <button className="end-call-btn" onClick={endCall}>Завершить</button>
        </div>
      )}
    </div>
  );
}

export default Chat;
